import 'server-only'

import { randomUUID } from 'node:crypto'
import { sealData, unsealData } from 'iron-session'
import * as z from 'zod'

import { env } from '@/lib/env'
import { logger } from '@/lib/logger'
import type { MediaKind } from '@/lib/post-form'

import { redditFetch } from './client'
import { parseResponse } from './listing'
import { requireReader } from './reader'
import { AssetLease } from './schemas/responses'

/*
 * File uploads (ADR 0008). Reddit's API gives a lease, and the file then goes to Reddit's own
 * storage bucket, outside the API. The file is streamed: it is never held whole or written down.
 * Nothing here logs a file name, an address or a lease field: a failed upload logs only the
 * bucket's status and error code.
 */

/** Reddit's upload buckets. A lease that names any other host is refused. */
const UPLOAD_HOSTS = new Set([
  'reddit-uploaded-media.s3-accelerate.amazonaws.com',
  'reddit-uploaded-video.s3-accelerate.amazonaws.com',
])

/** Long enough for the largest video on a slow line. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000
const ERROR_BODY_LIMIT = 4096
/** How long an upload can wait in the form before it is posted. */
const REFERENCE_TTL_SECONDS = 60 * 60

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
}

/** A refusal with words for the reader, and the status the upload route answers with. */
export class UploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'UploadError'
  }
}

const FAILED = "Reddit's upload didn't go through. Try again."

/**
 * The address a lease's `action` names, only over https on one of Reddit's buckets. A pointed-at
 * mock Reddit (tests) may also name itself.
 */
function uploadUrl(action: string): URL {
  const url = URL.parse(action, 'https://invalid.invalid')
  const api = new URL(env.REDDIT_API_BASE)
  if (url && api.hostname !== 'oauth.reddit.com' && url.host === api.host) {
    url.protocol = api.protocol
    return url
  }
  if (
    !url ||
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    !UPLOAD_HOSTS.has(url.hostname)
  ) {
    throw new UploadError("Reddit named an upload address this site doesn't use.", 502)
  }
  return url
}

interface Lease {
  url: URL
  fields: { name: string; value: string }[]
  assetId: string
  /** The address the file has once it is uploaded, which the post names. */
  fileUrl: string
}

/** Asks Reddit where to put a file of this type. The reader's own file name is never sent. */
export async function leaseAsset(type: string): Promise<Lease> {
  const { accessToken } = await requireReader()
  const path = '/api/media/asset.json'
  const json = await redditFetch(path, {
    token: accessToken,
    method: 'POST',
    form: { filepath: `upload.${EXTENSIONS[type]}`, mimetype: type },
  })
  const { args, asset } = parseResponse(json, AssetLease, path)
  const url = uploadUrl(args.action)
  const key = args.fields.find((field) => field.name === 'key')?.value
  if (!key) throw new UploadError("Reddit didn't say where the upload goes. Try again.", 502)
  return {
    url,
    fields: args.fields,
    assetId: asset.asset_id,
    fileUrl: `${url.href.replace(/\/$/, '')}/${key}`,
  }
}

function ascii(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, to))
}

function startsWith(bytes: Uint8Array, magic: number[]): boolean {
  return magic.every((byte, index) => bytes[index] === byte)
}

/** Brands of still pictures that share MP4's container. */
const PICTURE_BRANDS = new Set(['heic', 'heix', 'mif1', 'avif', 'avis'])

/** The first bytes a check needs. */
export const SNIFF_BYTES = 12

/** Whether a file's first bytes are those of the type it claims to be. */
export function looksLike(bytes: Uint8Array, type: string): boolean {
  if (bytes.length < SNIFF_BYTES) return false
  const atom = ascii(bytes, 4, 8)
  const movie = atom === 'ftyp' && !PICTURE_BRANDS.has(ascii(bytes, 8, 12))
  switch (type) {
    case 'image/png':
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    case 'image/jpeg':
      return startsWith(bytes, [0xff, 0xd8, 0xff])
    case 'image/gif':
      return /^GIF8[79]a/.test(ascii(bytes, 0, 6))
    case 'image/webp':
      return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP'
    case 'video/mp4':
      return movie
    case 'video/quicktime':
      return movie || ['moov', 'mdat', 'wide', 'free', 'skip', 'pnot'].includes(atom)
    default:
      return false
  }
}

function megabytes(bytes: string): number {
  return Math.round((Number(bytes) / 1_000_000) * 10) / 10
}

/** The one log of a failed upload. Both fields are absent when the storage wasn't reached. */
function logFailure(status?: number, code?: string): void {
  logger.warn('[reddit:upload] failed', { status, code })
}

/** S3 says why in XML. Only the too-large answer is turned into words of its own. */
async function refusal(response: Response): Promise<UploadError> {
  const xml = (await response.text().catch(() => '')).slice(0, ERROR_BODY_LIMIT)
  const tag = (name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1]
  const size = tag('ProposedSize')
  const max = tag('MaxSizeAllowed')
  // Only something shaped like an S3 code is logged, never other text from the body.
  const code = tag('Code')
  logFailure(response.status, /^[A-Za-z0-9]{1,64}$/.test(code ?? '') ? code : undefined)
  if (code === 'EntityTooLarge' && size && max) {
    const words = `That file is too large for Reddit (${megabytes(size)} MB; the limit is ${megabytes(max)} MB).`
    return new UploadError(words, 413)
  }
  return new UploadError(FAILED, 502)
}

/**
 * Sends one file to the leased address as a multipart form: the lease's fields in order, then the
 * file. `chunks` must give exactly `size` bytes: the length is declared up front, which S3 needs.
 */
export async function sendToBucket(
  lease: Lease,
  type: string,
  chunks: AsyncIterable<Uint8Array>,
  size: number,
  signal: AbortSignal,
): Promise<void> {
  const boundary = `upload-${randomUUID()}`
  const encode = (text: string) => new TextEncoder().encode(text)
  const head = encode(
    lease.fields
      .map(
        ({ name, value }) =>
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      )
      .join('') +
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="upload.${EXTENSIONS[type]}"\r\nContent-Type: ${type}\r\n\r\n`,
  )
  const tail = encode(`\r\n--${boundary}--\r\n`)

  async function* parts() {
    yield head
    yield* chunks
    yield tail
  }
  const iterator = parts()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next()
      if (next.done) controller.close()
      else controller.enqueue(next.value)
    },
    async cancel() {
      await iterator.return(undefined)
    },
  })

  let response: Response
  try {
    response = await fetch(lease.url, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(head.length + size + tail.length),
        'User-Agent': env.USER_AGENT,
      },
      body,
      // Node needs this to send a stream.
      duplex: 'half',
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.any([signal, AbortSignal.timeout(UPLOAD_TIMEOUT_MS)]),
    } as RequestInit)
  } catch (error) {
    if (error instanceof UploadError) throw error
    // A failure while reading the reader's file arrives as the fetch's cause.
    if (error instanceof Error && error.cause instanceof UploadError) throw error.cause
    if (!signal.aborted) logFailure()
    throw new UploadError(FAILED, 502)
  }
  // A redirect is not followed, so it stored nothing.
  if (!response.ok) throw await refusal(response)
  void response.body?.cancel().catch(() => {})
}

const Reference = z.object({
  purpose: z.literal('upload'),
  username: z.string(),
  kind: z.enum(['image', 'video']),
  assetId: z.string(),
  url: z.string(),
})
export type UploadReference = z.infer<typeof Reference>

/** Seals what was uploaded, so a post can only name this reader's own uploads. */
export function sealUpload(upload: {
  username: string
  kind: MediaKind
  assetId: string
  url: string
}): Promise<string> {
  return sealData(
    { purpose: 'upload', ...upload },
    { password: env.SESSION_SECRET, ttl: REFERENCE_TTL_SECONDS },
  )
}

/** The upload a reference names, or null when it is forged, expired, or someone else's. */
export async function unsealUpload(
  reference: string,
  username: string,
): Promise<UploadReference | null> {
  try {
    const data = await unsealData(reference, {
      password: env.SESSION_SECRET,
      ttl: REFERENCE_TTL_SECONDS,
    })
    const parsed = Reference.safeParse(data)
    return parsed.success && parsed.data.username === username ? parsed.data : null
  } catch {
    return null
  }
}
