import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import manifest from '@/app/manifest'
import { SHARE_IMAGE } from '@/lib/site'
import { type Png, readPng } from '@/tests/helpers/png'

/*
 * Home-screen icons get masked to a rounded square or a circle. Any
 * transparent pixel shows as black, and art near the edge gets cut, so every
 * icon must be an opaque square with the Snoo inset from the edges.
 */

const ICON_BACKGROUND = [0xff, 0x45, 0x00]
const SHARE_BACKGROUND = [0x0e, 0x0e, 0x10]

/** Maps a public URL to its file: `public/` first, then the `app/` metadata files. */
function fileFor(src: string): string {
  const fromPublic = path.join(process.cwd(), 'public', src)
  return path.relative(
    process.cwd(),
    existsSync(fromPublic) ? fromPublic : path.join(process.cwd(), 'app', src),
  )
}

function pixel(png: Png, x: number, y: number): number[] {
  const i = (y * png.width + x) * 4
  return Array.from(png.pixels.subarray(i, i + 4))
}

/** Pixels more than 2 off `rgb` on any channel, among those `include` picks. */
function offColor(png: Png, rgb: number[], include: (x: number, y: number) => boolean): string[] {
  const misses: string[] = []
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      if (!include(x, y)) continue
      const [r, g, b] = pixel(png, x, y)
      if (Math.abs(r! - rgb[0]!) > 2 || Math.abs(g! - rgb[1]!) > 2 || Math.abs(b! - rgb[2]!) > 2) {
        misses.push(`${x},${y}`)
      }
    }
  }
  return misses
}

function transparentPixels(png: Png): number {
  let count = 0
  for (let i = 3; i < png.pixels.length; i += 4) if (png.pixels[i] !== 255) count++
  return count
}

const icons = manifest().icons ?? []
const homeScreenIcons = [
  ...icons.map((icon) => ({ file: fileFor(icon.src), sizes: icon.sizes })),
  { file: fileFor('apple-icon.png'), sizes: '180x180' },
]

describe('home-screen icons', () => {
  it.each(homeScreenIcons)(
    '$file is a fully opaque square at its declared size',
    ({ file, sizes }) => {
      const png = readPng(file)
      expect(png.width).toBe(png.height)
      expect(`${png.width}x${png.height}`).toBe(sizes)
      expect(transparentPixels(png)).toBe(0)
      expect(png.hasAlpha, 'an alpha channel or tRNS chunk').toBe(false)
    },
  )

  it('fills each corner with the orangered background, so a mask never shows black', () => {
    for (const { file } of homeScreenIcons) {
      const png = readPng(file)
      const last = png.width - 1
      for (const [x, y] of [
        [0, 0],
        [last, 0],
        [0, last],
        [last, last],
      ]) {
        expect(pixel(png, x!, y!).slice(0, 3), `${file} at ${x},${y}`).toEqual(ICON_BACKGROUND)
      }
    }
  })

  it('lists a maskable icon in the manifest, alongside the regular ones', () => {
    expect(icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
    expect(icons.some((icon) => icon.purpose === undefined || icon.purpose === 'any')).toBe(true)
  })

  it('keeps the Snoo inside the maskable safe zone, the central circle 80% wide', () => {
    for (const icon of icons.filter((entry) => entry.purpose === 'maskable')) {
      const png = readPng(fileFor(icon.src))
      const center = (png.width - 1) / 2
      const radius = png.width * 0.4
      const outside = offColor(
        png,
        ICON_BACKGROUND,
        (x, y) => Math.hypot(x - center, y - center) > radius,
      )
      expect(outside, icon.src).toEqual([])
    }
  })
})

describe('share image', () => {
  const png = readPng(fileFor(SHARE_IMAGE.url))

  it('matches the size the metadata declares, with no transparency', () => {
    expect([png.width, png.height]).toEqual([SHARE_IMAGE.width, SHARE_IMAGE.height])
    expect(transparentPixels(png)).toBe(0)
    expect(png.hasAlpha).toBe(false)
  })

  it('keeps everything inside the centered square, so a square crop loses nothing', () => {
    const left = (png.width - png.height) / 2
    const right = left + png.height
    const outside = offColor(png, SHARE_BACKGROUND, (x) => x < left || x >= right)
    expect(outside).toEqual([])
  })
})
