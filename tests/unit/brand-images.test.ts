import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import manifest from '@/app/manifest'
import { LAUNCH_SCREENS } from '@/lib/launch-screens'
import { SHARE_IMAGE } from '@/lib/site'
import { type Png, readPng } from '@/tests/helpers/png'

/*
 * Home-screen icons get masked to a rounded square or a circle. Any
 * transparent pixel shows as black, and art near the edge gets cut, so every
 * icon must be an opaque square with the Snoo inset from the edges.
 */

const ICON_BACKGROUND = [0xff, 0x45, 0x00]
const SHARE_BACKGROUND = [0x0e, 0x11, 0x13]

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
// The one-color icon is a cut-out shape, not a square: it has its own checks below.
const homeScreenIcons = [
  ...icons
    .filter((icon) => icon.purpose !== 'monochrome')
    .map((icon) => ({ file: fileFor(icon.src), sizes: icon.sizes })),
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

describe('one-color icon', () => {
  const icon = icons.find((entry) => entry.purpose === 'monochrome')
  /** A point of the 256-unit logo on the 512px icon, which draws it at the maskable scale. */
  const at = (x: number, y: number) => [Math.round(71.7 + x * 1.44), Math.round(71.7 + y * 1.44)]
  const alpha = (png: Png, [x, y]: number[]) => pixel(png, x!, y!)[3]

  it('is the logo outline in one color, with the eyes and mouth cut out', () => {
    const png = readPng(fileFor(icon!.src))
    expect(`${png.width}x${png.height}`).toBe(icon!.sizes)
    expect(alpha(png, at(128, 105))).toBe(255)
    for (const hole of [at(88, 141), at(168, 141), at(128, 179)]) expect(alpha(png, hole)).toBe(0)
    let colored = 0
    for (let i = 0; i < png.pixels.length; i += 4) {
      if (png.pixels[i + 3] !== 0 && png.pixels[i]! < 250) colored++
    }
    expect(colored).toBe(0)
  })

  it('stays inside the safe zone', () => {
    const png = readPng(fileFor(icon!.src))
    const center = (png.width - 1) / 2
    let outside = 0
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const far = Math.hypot(x - center, y - center) > png.width * 0.4
        if (far && pixel(png, x, y)[3] !== 0) outside++
      }
    }
    expect(outside).toBe(0)
  })
})

describe('launch screens', () => {
  // Reading every pixel of every picture is slow, so one screen of each kind stands for them.
  const sample = LAUNCH_SCREENS.filter((screen) => [750, 1179, 2360].includes(screen.width))

  it('are one picture per screen and theme, each at its screen size', () => {
    expect(new Set(LAUNCH_SCREENS.map((screen) => screen.media)).size).toBe(LAUNCH_SCREENS.length)
    for (const screen of LAUNCH_SCREENS) {
      const header = readFileSync(fileFor(screen.url))
      expect([header.readUInt32BE(16), header.readUInt32BE(20)], screen.url).toEqual([
        screen.width,
        screen.height,
      ])
    }
    expect(sample.length).toBeGreaterThanOrEqual(6)
  })

  // One picture per test, so a busy machine never runs one test up to the time limit.
  it.each(sample)('$url is the page color with the logo in the middle', (screen) => {
    const png = readPng(fileFor(screen.url))
    expect(png.hasAlpha).toBe(false)
    const background = screen.theme === 'dark' ? [0x0e, 0x11, 0x13] : [255, 255, 255]
    expect(pixel(png, 0, 0).slice(0, 3), screen.url).toEqual(background)
    // Orangered just inside the top of the 96pt round logo, background just above it.
    const middle = Math.floor(png.width / 2)
    const top = png.height / 2 - 48 * screen.ratio
    expect(pixel(png, middle, top + 4 * screen.ratio).slice(0, 3)).toEqual(ICON_BACKGROUND)
    expect(pixel(png, middle, top - 4).slice(0, 3)).toEqual(background)
  })

  it('cover current iPhones and iPads in both themes', () => {
    const screens = LAUNCH_SCREENS.map((screen) => `${screen.width}x${screen.height}`)
    for (const size of ['1206x2622', '1320x2868', '750x1334', '2064x2752', '2752x2064']) {
      expect(screens.filter((screen) => screen === size)).toHaveLength(2)
    }
  })

  it('stay small: under 1 MB together', () => {
    const bytes = LAUNCH_SCREENS.reduce((sum, { url }) => sum + statSync(fileFor(url)).size, 0)
    expect(bytes).toBeLessThan(1_000_000)
  })
})
