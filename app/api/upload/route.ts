import { headers } from 'next/headers'

import { runInPlace } from '@/lib/actions/run-action'
import { requireAuth } from '@/lib/auth/session'
import { IMAGE_MAX_BYTES, mediaKind, VIDEO_MAX_BYTES } from '@/lib/post-form'
import {
  leaseAsset,
  looksLike,
  sealUpload,
  sendToBucket,
  SNIFF_BYTES,
  UploadError,
} from '@/lib/reddit/uploads'

/*
 * One file of a new post: the request's body is the file, streamed on to Reddit's storage
 * (ADR 0008). The proxy doesn't run here, so this checks everything itself.
 */

const MAX_UPLOADS_AT_ONCE = 3
/** Uploads under way, by username. */
const active = new Map<string, number>()

function answer(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

function refuse(message: string, status: number): Response {
  return answer({ ok: false, error: { message } }, status)
}

/** The check Server Actions make: the page sending this is on the host it was sent to. */
async function isSameSite(): Promise<boolean> {
  const sent = await headers()
  const site = sent.get('sec-fetch-site')
  if (site && site !== 'same-origin') return false
  const origin = URL.parse(sent.get('origin') ?? '')
  const host = sent.get('x-forwarded-host')?.split(',')[0]?.trim() ?? sent.get('host')
  return origin !== null && origin.host === host
}

/** The body's bytes, checked as they pass: the type's first bytes, and no more or less than said. */
async function* checked(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  first: Uint8Array,
  size: number,
): AsyncGenerator<Uint8Array> {
  let total = 0
  for (let chunk = first; ;) {
    total += chunk.byteLength
    if (total > size) throw new UploadError('That file is larger than it said.', 413)
    yield chunk
    const next = await reader.read()
    if (next.done) break
    chunk = next.value
  }
  if (total !== size) throw new UploadError("The file didn't arrive whole. Try again.", 400)
}

/** At least the bytes a type check needs, unless the file is shorter. */
async function head(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<Uint8Array> {
  let bytes = new Uint8Array()
  while (bytes.length < SNIFF_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    bytes = new Uint8Array([...bytes, ...value])
  }
  return bytes
}

async function upload(request: Request, username: string): Promise<Response> {
  const type = request.headers.get('content-type') ?? ''
  const kind = mediaKind(type)
  if (!kind) return refuse('Use a PNG, JPEG, GIF, WebP, MP4 or MOV file.', 415)
  const size = Number(request.headers.get('content-length') ?? Number.NaN)
  if (!Number.isSafeInteger(size) || size <= 0 || !request.body) {
    return refuse("The file didn't say how large it is.", 411)
  }
  const limit = kind === 'image' ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES
  if (size > limit) {
    const what = kind === 'image' ? 'Images' : 'Videos'
    return refuse(`${what} can be up to ${limit / 1_000_000} MB.`, 413)
  }

  const running = active.get(username) ?? 0
  if (running >= MAX_UPLOADS_AT_ONCE) {
    return refuse('Wait for your other uploads to finish.', 429)
  }
  active.set(username, running + 1)
  const reader = request.body.getReader()
  try {
    const first = await head(reader)
    if (!looksLike(first, type)) return refuse("That file isn't what its type says.", 415)
    const lease = await leaseAsset(type)
    await sendToBucket(lease, type, checked(reader, first, size), size, request.signal)
    const asset = await sealUpload({ username, kind, assetId: lease.assetId, url: lease.fileUrl })
    return answer({ ok: true, data: { asset } })
  } catch (error) {
    if (error instanceof UploadError) return refuse(error.message, error.status)
    throw error
  } finally {
    void reader.cancel().catch(() => {})
    const left = (active.get(username) ?? 1) - 1
    if (left > 0) active.set(username, left)
    else active.delete(username)
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!(await isSameSite())) return refuse("That request wasn't valid.", 403)
  const result = await runInPlace(async () => {
    const { username } = await requireAuth()
    return upload(request, username)
  })
  if (result.ok) return result.data
  const status = { SIGNED_OUT: 401, RATE_LIMITED: 429 }[result.error.code as string] ?? 502
  return answer({ ok: false, error: { message: result.error.message } }, status)
}
