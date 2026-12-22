import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'

import { readPng } from '@/tests/helpers/png'
import { encodePng, readRgb } from '@/tools/lib/png'

const folder = mkdtempSync(join(tmpdir(), 'png-'))
afterAll(() => rmSync(folder, { recursive: true }))

function chunk(type: string, body: Buffer) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(body.length, 0)
  head.write(type, 4, 'ascii')
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc32(body, crc32(type)))
  return Buffer.concat([head, body, check])
}

/** An 8-bit RGB PNG whose rows use the given filters, from the bytes each row stores. */
function rgbPng(width: number, rows: [number, number[]][], colorType = 2) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(rows.length, 4)
  header.set([8, colorType, 0, 0, 0], 8)
  const raw = Buffer.from(rows.flatMap(([filter, bytes]) => [filter, ...bytes]))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function decoded(data: Buffer) {
  const file = join(folder, 'picture.png')
  writeFileSync(file, data)
  const { pixels } = readPng(file)
  return [...pixels].filter((_, index) => index % 4 !== 3)
}

describe('readRgb', () => {
  it('undoes every row filter', () => {
    const png = rgbPng(2, [
      [0, [10, 20, 30, 40, 50, 60]],
      [1, [10, 20, 30, 30, 30, 30]],
      [2, [1, 1, 1, 1, 1, 1]],
      [3, [6, 11, 16, 16, 16, 16]],
      [4, [1, 1, 1, 1, 1, 1]],
    ])
    expect([...readRgb(png).pixels]).toEqual(decoded(png))
  })

  it('turns away another kind of PNG', () => {
    expect(() => readRgb(rgbPng(1, [[0, [0, 0, 0, 0]]], 6))).toThrow('Not an 8-bit RGB PNG')
  })
})

describe('encodePng', () => {
  it('writes a picture that reads back the same', () => {
    const pixels = Uint8Array.from([255, 255, 255, 14, 17, 19, 255, 69, 0, 255, 255, 255])
    expect(decoded(encodePng({ width: 2, height: 2, pixels }))).toEqual([...pixels])
  })

  it('gives a color past the 256th the nearest one kept', () => {
    // 256 grays used twice each, then one reddish pixel used once.
    const grays = Array.from({ length: 256 }, (_, v) => [v, v, v, v, v, v]).flat()
    const pixels = Uint8Array.from([...grays, 12, 9, 9])
    const read = decoded(encodePng({ width: 513, height: 1, pixels }))
    expect(read.slice(-3)).toEqual([10, 10, 10])
  })
})
