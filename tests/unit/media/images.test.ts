import { describe, expect, it } from 'vitest'

import { imageSet, previewImageSet } from '@/lib/media/images'
import { Link } from '@/lib/reddit/schemas/link'
import { samples } from '@/tests/helpers/fixtures'

const widths = (srcSet: string) =>
  srcSet.split(', ').map((entry) => Number.parseInt(entry.split(' ')[1]!, 10))

const previews = samples('Link').flatMap((value) => Link.parse(value).preview?.images ?? [])
const sized = (width: number, height: number) => ({
  url: `https://preview.redd.it/p.jpg?width=${width}`,
  width,
  height,
})

describe('the pictures a card offers', () => {
  it('leaves out previews Reddit cropped from a very tall picture', () => {
    const tall = previews.find(({ source }) => source.height > source.width * 2)!
    const image = previewImageSet(tall)!
    expect(widths(image.cardSrcSet)).toEqual([tall.source.width])
    // Thumbnails are cropped anyway, so they keep the small files.
    expect(widths(image.srcSet)).toContain(108)
  })

  it('keeps every preview that differs from the source only by rounding', () => {
    const whole = previews.filter(({ source }) => source.height <= source.width * 2)
    expect(whole.length).toBeGreaterThan(10)
    for (const preview of whole) {
      const { cardSrcSet, srcSet } = previewImageSet(preview)!
      // The one difference: the source, once a preview 1080 wide is there to stand for it.
      const capped = preview.resolutions.some(({ width }) => width === 1080)
      expect(widths(cardSrcSet)).toEqual(widths(srcSet).filter((width) => !capped || width <= 1080))
    }
  })

  it('stops at 1080 wide, so a sharp screen does not fetch the original', () => {
    const image = imageSet(sized(3000, 2000), [sized(640, 427), sized(1080, 720)])!
    expect(widths(image.cardSrcSet)).toEqual([640, 1080])
    expect(image.src).toBe(sized(3000, 2000).url)
  })

  it('keeps the source when no preview 1080 wide shows the whole picture', () => {
    expect(widths(imageSet(sized(900, 600), [sized(640, 427)])!.cardSrcSet)).toEqual([640, 900])
    const cut = imageSet(sized(3000, 9000), [sized(640, 1920), sized(1080, 2160)])!
    expect(widths(cut.cardSrcSet)).toEqual([640, 3000])
  })

  it('offers the source on the post page, still without cropped previews', () => {
    const image = imageSet(sized(3000, 2000), [sized(640, 427), sized(1080, 720)])!
    expect(widths(image.fullSrcSet!)).toEqual([640, 1080, 3000])
    const tall = previews.find(({ source }) => source.height > source.width * 2)!
    const imageTall = previewImageSet(tall)!
    expect(widths(imageTall.fullSrcSet!)).toEqual([tall.source.width])
    const cut = imageSet(sized(3000, 9000), [sized(640, 1920), sized(1080, 2160)])!
    expect(widths(cut.fullSrcSet!)).toEqual([640, 3000])
  })
})
