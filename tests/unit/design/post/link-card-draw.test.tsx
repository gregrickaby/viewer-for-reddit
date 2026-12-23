import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { describe, expect, it } from 'vitest'

import { LINK_CARD_SIZES, LinkCard, type LinkCardShape } from '@/components/design/post/link-card'

/*
 * The real image library draws the card here, so a style it can't draw fails a test. Every
 * picture is a data URL and the text is Latin, so it downloads nothing.
 */

const font = await readFile(join(process.cwd(), 'assets/fonts/RedditSans-Bold.ttf'))
const icon = `data:image/png;base64,${await readFile(join(process.cwd(), 'app/icon.png'), 'base64')}`

const base = {
  community: 'pics',
  communityIcon: null,
  isVideo: false,
  logo: icon,
  numComments: 2,
  picture: icon,
  score: 1234,
  title: 'A title long enough to wrap onto a second line of the card',
}

const VARIANTS: Array<[string, Partial<Parameters<typeof LinkCard>[0]>]> = [
  ['a picture', {}],
  ['a video', { isVideo: true }],
  ["a community's icon", { communityIcon: icon }],
  ['text', { picture: null, score: null }],
]

const SHAPES: LinkCardShape[] = ['square', 'wide']

describe('a drawn link card', () => {
  it.each(
    VARIANTS.flatMap(([name, props]) => SHAPES.map((shape) => [name, shape, props] as const)),
  )(
    'is a PNG of the right size for %s, %s',
    async (_, shape, props) => {
      const size = LINK_CARD_SIZES[shape]
      const image = new ImageResponse(<LinkCard {...base} {...props} shape={shape} />, {
        ...size,
        fonts: [{ name: 'Reddit Sans', data: font, weight: 700, style: 'normal' }],
      })
      const png = Buffer.from(await image.arrayBuffer())
      expect(png.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
      // The first chunk, IHDR, starts with the width and height.
      expect({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) }).toEqual(size)
    },
    20_000,
  )
})
