import 'server-only'

import { safeMediaUrl } from '@/lib/media/url'

/** Preview bots give up quickly, and a card missing something is better than none. */
const WAIT_MS = 3000

/** The types `ImageResponse` draws, by their first bytes. It leaves a WebP blank. */
const SIGNATURES: ReadonlyArray<[type: string, bytes: number[]]> = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/gif', [0x47, 0x49, 0x46, 0x38]],
]

/**
 * The bytes at `url`, or null on a redirect, a refusal, a failed or slow download, or one over
 * `maxBytes`. The body of a refused or oversized answer is cancelled. `signal` replaces the
 * time limit.
 *
 * @returns `status` is the answer's, or 0 when there was none.
 */
export async function downloadBytes(
  url: string,
  maxBytes: number,
  { headers, signal }: { headers?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<{ status: number; bytes: Buffer | null }> {
  let status = 0
  try {
    const response = await fetch(url, {
      headers,
      redirect: 'error',
      signal: signal ?? AbortSignal.timeout(WAIT_MS),
    })
    status = response.status
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      return { status, bytes: null }
    }
    const chunks: Uint8Array[] = []
    let size = 0
    // Returning early cancels the rest of the download.
    for await (const chunk of response.body) {
      size += chunk.byteLength
      if (size > maxBytes) return { status, bytes: null }
      chunks.push(chunk)
    }
    return { status, bytes: Buffer.concat(chunks) }
  } catch {
    return { status, bytes: null }
  }
}

/**
 * A picture from one of Reddit's media hosts as a data URL, or null when it can't be drawn:
 * another host, a failed download as in `downloadBytes`, or another type.
 */
export async function downloadCardPicture(
  raw: string | null,
  maxBytes: number,
): Promise<string | null> {
  const url = safeMediaUrl(raw)
  if (!url) return null
  // Reddit converts to WebP for whoever accepts it.
  const { bytes } = await downloadBytes(url, maxBytes, {
    headers: { Accept: 'image/jpeg, image/png, image/gif' },
  })
  if (!bytes) return null
  const type = SIGNATURES.find(([, start]) => start.every((byte, i) => bytes[i] === byte))?.[0]
  return type ? `data:${type};base64,${bytes.toString('base64')}` : null
}
