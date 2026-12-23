import 'server-only'

import { safeMediaUrl } from '@/lib/media/url'

/** Preview bots give up quickly, and a card without the picture is better than none. */
const WAIT_MS = 3000

/** The types `ImageResponse` draws, by their first bytes. It leaves a WebP blank. */
const SIGNATURES: ReadonlyArray<[type: string, bytes: number[]]> = [
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/gif', [0x47, 0x49, 0x46, 0x38]],
]

/**
 * A picture from one of Reddit's media hosts as a data URL, or null when it can't be drawn:
 * another host, a redirect, a failed or slow download, over `maxBytes`, or another type.
 */
export async function downloadCardPicture(
  raw: string | null,
  maxBytes: number,
): Promise<string | null> {
  const url = safeMediaUrl(raw)
  if (!url) return null
  try {
    const response = await fetch(url, {
      // Reddit converts to WebP for whoever accepts it.
      headers: { Accept: 'image/jpeg, image/png, image/gif' },
      redirect: 'error',
      signal: AbortSignal.timeout(WAIT_MS),
    })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      return null
    }
    const chunks: Uint8Array[] = []
    let size = 0
    // Returning early cancels the rest of the download.
    for await (const chunk of response.body) {
      size += chunk.byteLength
      if (size > maxBytes) return null
      chunks.push(chunk)
    }
    const bytes = Buffer.concat(chunks)
    const type = SIGNATURES.find(([, start]) => start.every((byte, i) => bytes[i] === byte))?.[0]
    return type ? `data:${type};base64,${bytes.toString('base64')}` : null
  } catch {
    return null
  }
}
