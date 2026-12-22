import { describe, expect, it } from 'vitest'

import { hasInlineMedia, inlineFor, inlineMedia } from '@/lib/media/inline'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import { sample, samples } from '@/tests/helpers/fixtures'

const bare = (url: string) =>
  `<a href="${url}" target="_blank" rel="noopener noreferrer nofollow ugc">${url}</a>`
const animated = sample(
  'MediaMetadataItem',
  (v) => v.e === 'AnimatedImage' && typeof v.ext !== 'string',
)
const image = sample('MediaMetadataItem', (v) => v.e === 'Image' && v.status === 'valid')

describe('inlineFor', () => {
  it('uses media_metadata for uploads, keyed by file name', () => {
    const id = String(animated.id)
    expect(inlineFor(`https://i.redd.it/${id}.gif`, { [id]: animated })).toMatchObject({
      kind: 'loop',
      mp4: expect.stringMatching(/^https:\/\/preview\.redd\.it\//),
      width: (animated.s as { x: number }).x,
    })
    const imageId = String(image.id)
    expect(
      inlineFor(`https://preview.redd.it/${imageId}.jpg?width=640`, { [imageId]: image }),
    ).toMatchObject({
      kind: 'image',
      srcSet: expect.stringContaining('w,'),
    })
  })

  it('still shows unknown uploads that are images, without a size', () => {
    expect(inlineFor('https://i.redd.it/unknown.png', {})).toMatchObject({
      kind: 'image',
      width: null,
    })
    expect(inlineFor('https://i.redd.it/unknown.mp4', {})).toBeNull()
  })

  it('plays Giphy-picker GIFs as MP4 loops, sized when Reddit knows the size', () => {
    expect(inlineFor('https://giphy.com/gifs/pHMEDO9sh8iha', {})).toEqual({
      kind: 'loop',
      mp4: 'https://media.giphy.com/media/pHMEDO9sh8iha/giphy.mp4',
      poster: null,
      width: null,
      height: null,
    })
    const picker = sample('MediaMetadataItem', (v) => typeof v.ext === 'string')
    const id = String(picker.ext).split('/').at(-1)!.split('-').at(-1)!
    expect(inlineFor(`https://giphy.com/gifs/${id}`, { [`giphy|${id}`]: picker })).toMatchObject({
      width: expect.any(Number),
    })
    expect(inlineFor('https://giphy.com/explore/cats', {})).toBeNull()
  })

  it('turns Imgur GIFVs into loops and stills into images', () => {
    expect(inlineFor('https://i.imgur.com/zNdTy3j.gifv', {})).toMatchObject({
      kind: 'loop',
      mp4: 'https://i.imgur.com/zNdTy3j.mp4',
    })
    expect(inlineFor('https://i.imgur.com/bFnEmAn.jpg', {})).toMatchObject({
      kind: 'image',
      src: 'https://i.imgur.com/bFnEmAn.jpg',
    })
    expect(inlineFor('https://i.imgur.com/bFnEmAn.txt', {})).toBeNull()
  })

  it('ignores other hosts and broken URLs', () => {
    expect(inlineFor('https://example.com/a.gif', {})).toBeNull()
    expect(inlineFor('https://i.redd.it.evil.com/a.gif', {})).toBeNull()
    expect(inlineFor('not a url', {})).toBeNull()
  })
})

describe('inlineMedia', () => {
  it('replaces bare media links with inline media', () => {
    const html = `<p>${bare('https://i.imgur.com/zNdTy3j.gifv')}</p>`
    expect(inlineMedia(html, null)).toBe(
      '<p><span data-inline-media><video src="https://i.imgur.com/zNdTy3j.mp4" aria-label="Animated picture in the text" muted loop playsinline autoplay controls preload="metadata"></video></span></p>',
    )
  })

  it('renders sized images linking to the original, with a srcset', () => {
    const id = String(image.id)
    const out = inlineMedia(bare(`https://preview.redd.it/${id}.jpg`), { [id]: image })
    expect(out).toMatch(
      /^<span data-inline-media><a href="https:\/\/preview\.redd\.it\/[^"]+" target="_blank" rel="noopener noreferrer" aria-haspopup="dialog" data-picture="" data-src="https:\/\/preview\.redd\.it\/[^"]+" data-alt="Picture in the text" data-width="\d+" data-height="\d+"><img src="[^"]+" srcset="[^"]+" sizes="[^"]+" width="\d+" height="\d+" alt="Picture in the text" loading="lazy" decoding="async"><\/a><\/span>$/,
    )
  })

  it('marks only the pictures it draws: markup an author writes loses its data attributes', () => {
    const hostile =
      '<p><a href="https://example.com/x" data-picture="" data-src="https://i.redd.it/evil.jpg" data-alt="x">go</a>' +
      '<span data-inline-media><a href="https://example.com/y" data-picture="">y</a></span></p>'
    const clean = sanitizeRedditHtml(hostile, { inlineMedia: { metadata: {}, fitLoops: 400 } })
    expect(clean).not.toContain('data-picture')
    expect(clean).not.toContain('data-src')
    expect(clean).not.toContain('data-inline-media')
    expect(clean).toContain('href="https://example.com/x"')
  })

  it('writes the full-size file once, escaped, for the viewer', () => {
    const out = inlineMedia(bare('https://i.redd.it/a.jpg'), {})
    expect(out).toContain('href="https://i.redd.it/a.jpg"')
    expect(out).toContain('data-src="https://i.redd.it/a.jpg"')
    expect(out).toContain('data-picture=""')
    expect(out).not.toContain('data-width')
  })

  it('adds a poster and size to known animated uploads', () => {
    const id = String(animated.id)
    expect(inlineMedia(bare(`https://i.redd.it/${id}.gif`), { [id]: animated })).toMatch(
      /<video src="[^"]+" poster="[^"]+" width="\d+" height="\d+" aria-label="[^"]+" muted/,
    )
  })

  it('keeps links with real text, and links to other hosts', () => {
    const titled = '<a href="https://i.imgur.com/zNdTy3j.gifv" target="_blank" rel="x">this gif</a>'
    expect(inlineMedia(titled, null)).toBe(titled)
    expect(inlineMedia(bare('https://example.com/a.gif'), null)).toBe(
      bare('https://example.com/a.gif'),
    )
  })

  it('handles empty link text and escaped characters', () => {
    expect(inlineMedia('<a href="https://i.redd.it/x.png"></a>', {})).toContain(
      '<img src="https://i.redd.it/x.png"',
    )
    const amp = 'https://i.redd.it/x.png?a=1&amp;b=2'
    expect(inlineMedia(`<a href="${amp}">${amp}</a>`, {})).toContain(
      'src="https://i.redd.it/x.png?a=1&amp;b=2"',
    )
  })

  it('falls back to the GIF when an animated upload has no MP4', () => {
    const gifOnly = { ...animated, s: { ...(animated.s as object), mp4: undefined } }
    const id = String(animated.id)
    expect(inlineFor(`https://i.redd.it/${id}.gif`, { [id]: gifOnly })).toMatchObject({
      kind: 'image',
    })
  })
})

describe('inlineMedia: names and sizes', () => {
  const gif = (x: number, y: number) => {
    const entry = { ...animated, s: { ...(animated.s as object), x, y } }
    const id = String(animated.id)
    return inlineMedia(bare(`https://i.redd.it/${id}.gif`), { [id]: entry }, { fitLoops: 240 })
  }

  it("names the picture that is its link's only content, and the loop", () => {
    const out = inlineMedia(bare('https://i.redd.it/x.png'), {})
    expect(out).toContain('<a href="https://i.redd.it/x.png"')
    expect(out).toContain('alt="Picture in the text"')
    expect(inlineMedia(bare('https://i.imgur.com/a.gifv'), {})).toContain(
      'aria-label="Animated picture in the text"',
    )
  })

  it('leaves a link with text alone, so it keeps its own name', () => {
    const text = '<a href="https://i.redd.it/x.png" target="_blank" rel="x">the picture</a>'
    expect(inlineMedia(`<p>${text}</p>`, {})).toBe(`<p>${text}</p>`)
  })

  it('fits a tall loop within 240 by 240 and keeps its ratio', () => {
    expect(gif(720, 1280)).toContain('width="135" height="240"')
  })

  it('fits a wide loop', () => {
    expect(gif(480, 270)).toContain('width="240" height="135"')
  })

  it('never rounds a very wide loop down to a zero height', () => {
    expect(gif(4000, 4)).toContain('width="240" height="1"')
  })

  it('keeps a loop that is already small', () => {
    expect(gif(200, 100)).toContain('width="200" height="100"')
  })

  it('leaves a loop with no size without one, and fits nothing unless asked', () => {
    expect(inlineMedia(bare('https://i.imgur.com/a.gifv'), {}, { fitLoops: 240 })).not.toMatch(
      /width=/,
    )
    const id = String(animated.id)
    const { x, y } = animated.s as { x: number; y: number }
    expect(inlineMedia(bare(`https://i.redd.it/${id}.gif`), { [id]: animated })).toContain(
      `width="${x}" height="${y}"`,
    )
  })

  it('does not resize pictures', () => {
    const id = String(image.id)
    const { x, y } = image.s as { x: number; y: number }
    expect(
      inlineMedia(bare(`https://preview.redd.it/${id}.jpg`), { [id]: image }, { fitLoops: 20 }),
    ).toContain(`width="${x}" height="${y}"`)
  })
})

describe('sanitizeRedditHtml with inline media', () => {
  it('applies only when asked', () => {
    const html = `<div class="md"><p><a href="https://giphy.com/gifs/pHMEDO9sh8iha">https://giphy.com/gifs/pHMEDO9sh8iha</a></p></div>`
    expect(sanitizeRedditHtml(html)).not.toContain('<video')
    expect(sanitizeRedditHtml(html, { inlineMedia: { metadata: null } })).toContain(
      '<video src="https://media.giphy.com/media/pHMEDO9sh8iha/giphy.mp4"',
    )
  })

  it('shows real comment media inline', () => {
    const comment = samples('Comment').find((value) =>
      String(value.body_html).includes('giphy.com/gifs'),
    )
    if (!comment) return
    expect(
      sanitizeRedditHtml(String(comment.body_html), { inlineMedia: { metadata: null } }),
    ).toContain('giphy.mp4')
  })
})

describe('hasInlineMedia', () => {
  it("spots inline media, which Reddit's own markup can't imitate", () => {
    const url = 'https://i.redd.it/abc.png'
    expect(hasInlineMedia(inlineMedia(`<p>${bare(url)}</p>`, {}))).toBe(true)
    expect(hasInlineMedia(`<p>${bare(url).replace(`>${url}<`, '>a picture<')}</p>`)).toBe(false)
    const forged = sanitizeRedditHtml('<p><span data-inline-media>not media</span></p>')
    expect(hasInlineMedia(forged!)).toBe(false)
  })
})
