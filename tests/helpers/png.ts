import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

/*
 * A minimal PNG reader for checking committed images: 8-bit RGB, RGBA or
 * palette, not interlaced. Anything else throws, so a test never passes on a format it
 * can't read.
 */

export interface Png {
  width: number
  height: number
  /** RGBA, four bytes per pixel, row by row. */
  pixels: Uint8Array
  /** True when the file carries any alpha: an alpha channel or a `tRNS` chunk. */
  hasAlpha: boolean
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function readPng(file: string): Png {
  const data = readFileSync(file)
  if (!data.subarray(0, 8).equals(SIGNATURE)) throw new Error(`${file} is not a PNG`)

  let width = 0
  let height = 0
  let colorType = -1
  let hasTrns = false
  let palette: Buffer = Buffer.alloc(0)
  const idat: Buffer[] = []

  for (let offset = 8; offset < data.length;) {
    const length = data.readUInt32BE(offset)
    const type = data.toString('ascii', offset + 4, offset + 8)
    const body = data.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      const bitDepth = body[8]
      colorType = body[9]!
      const interlace = body[12]
      if (bitDepth !== 8 || interlace !== 0 || ![2, 3, 6].includes(colorType)) {
        throw new Error(
          `${file}: unsupported PNG (bit depth ${bitDepth}, color type ${colorType}, interlace ${interlace})`,
        )
      }
    } else if (type === 'PLTE') {
      palette = body
    } else if (type === 'tRNS') {
      hasTrns = true
    } else if (type === 'IDAT') {
      idat.push(body)
    }
    offset += 12 + length
  }

  const channels = colorType === 6 ? 4 : colorType === 3 ? 1 : 3
  const stride = width * channels
  const raw = inflateSync(Buffer.concat(idat))
  const rows = new Uint8Array(stride * height)

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? rows[y * stride + x - channels]! : 0
      const b = y > 0 ? rows[(y - 1) * stride + x]! : 0
      const c = x >= channels && y > 0 ? rows[(y - 1) * stride + x - channels]! : 0
      rows[y * stride + x] = (line[x]! + predict(filter, a, b, c)) & 0xff
    }
  }

  const pixels = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const [from, at] = colorType === 3 ? [palette, rows[i]! * 3] : [rows, i * channels]
    pixels[i * 4] = from[at]!
    pixels[i * 4 + 1] = from[at + 1]!
    pixels[i * 4 + 2] = from[at + 2]!
    pixels[i * 4 + 3] = channels === 4 ? rows[i * channels + 3]! : 255
  }

  return { width, height, pixels, hasAlpha: channels === 4 || hasTrns }
}

function predict(filter: number | undefined, a: number, b: number, c: number): number {
  switch (filter) {
    case 0:
      return 0
    case 1:
      return a
    case 2:
      return b
    case 3:
      return (a + b) >> 1
    case 4: {
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
    }
    default:
      throw new Error(`Unknown PNG filter ${filter}`)
  }
}
