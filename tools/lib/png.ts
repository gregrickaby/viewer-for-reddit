/* A small PNG encoder for the generated pictures: 8-bit RGB, compressed as far as zlib goes. */
import { crc32, deflateSync, inflateSync } from 'node:zlib'

export interface Rgb {
  width: number
  height: number
  /** Three bytes per pixel, row by row. */
  pixels: Uint8Array
}

/** Reads an 8-bit RGB PNG that isn't interlaced, as a Playwright screenshot is. */
export function readRgb(data: Buffer): Rgb {
  const width = data.readUInt32BE(16)
  const height = data.readUInt32BE(20)
  if (data[24] !== 8 || data[25] !== 2 || data[28] !== 0) throw new Error('Not an 8-bit RGB PNG')
  const idat: Buffer[] = []
  for (let offset = 8; offset < data.length; offset += 12 + data.readUInt32BE(offset)) {
    if (data.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
      idat.push(data.subarray(offset + 8, offset + 8 + data.readUInt32BE(offset)))
    }
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * 3
  const pixels = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!
    for (let x = 0; x < stride; x++) {
      const a = x >= 3 ? pixels[y * stride + x - 3]! : 0
      const b = y > 0 ? pixels[(y - 1) * stride + x]! : 0
      const c = x >= 3 && y > 0 ? pixels[(y - 1) * stride + x - 3]! : 0
      const p = a + b - c
      const paeth =
        Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
          ? a
          : Math.abs(p - b) <= Math.abs(p - c)
            ? b
            : c
      const guess = [0, a, b, (a + b) >> 1, paeth][filter]!
      pixels[y * stride + x] = raw[y * (stride + 1) + 1 + x]! + guess
    }
  }
  return { width, height, pixels }
}

function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'ascii')
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc32(body, crc32(type)))
  return Buffer.concat([head, body, check])
}

/**
 * The 256 most used colors, and each pixel as the number of the nearest one. A launch picture is
 * one flat color but for its logo, so only the logo's soft edges and shading move, barely.
 */
function indexed(pixels: Uint8Array): { palette: number[]; indexes: Uint8Array } {
  const counts = new Map<number, number>()
  const colorAt = (i: number) => (pixels[i]! << 16) | (pixels[i + 1]! << 8) | pixels[i + 2]!
  for (let i = 0; i < pixels.length; i += 3) {
    counts.set(colorAt(i), (counts.get(colorAt(i)) ?? 0) + 1)
  }
  const palette = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!).slice(0, 256)
  const far = (a: number, b: number) =>
    ((a >> 16) - (b >> 16)) ** 2 +
    (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 +
    ((a & 255) - (b & 255)) ** 2
  const known = new Map(palette.map((color, index) => [color, index]))
  const indexes = new Uint8Array(pixels.length / 3)
  for (let i = 0; i < pixels.length; i += 3) {
    const color = colorAt(i)
    let index = known.get(color)
    if (index === undefined) {
      index = 0
      for (let j = 1; j < palette.length; j++) {
        if (far(color, palette[j]!) < far(color, palette[index]!)) index = j
      }
      known.set(color, index)
    }
    indexes[i / 3] = index
  }
  return { palette, indexes }
}

/** Writes a palette PNG, a third of the bytes of an RGB one before compression. */
export function encodePng({ width, height, pixels }: Rgb): Buffer {
  const { palette, indexes } = indexed(pixels)
  // Each row starts with a zero: no filter, which suits palette numbers.
  const raw = Buffer.alloc((width + 1) * height)
  for (let y = 0; y < height; y++) {
    raw.set(indexes.subarray(y * width, (y + 1) * width), y * (width + 1) + 1)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 3, 0, 0, 0], 8)
  const colors = Buffer.from(palette.flatMap((c) => [c >> 16, (c >> 8) & 255, c & 255]))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', colors),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
