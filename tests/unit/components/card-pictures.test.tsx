// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'
import { mapCompactCard, mapPostCard } from '@/components/feed/map-post-card'
import type { PostMedia } from '@/lib/view-models'
import { imageSet, postView } from '@/tests/helpers/views'

const BASE = 'https://preview.redd.it/p.jpg?width='
const SOURCE = 'https://i.redd.it/p.jpg'
const SRC_SET = [
  ...[108, 216, 320, 640, 960, 1080].map((width) => `${BASE}${width} ${width}w`),
  `${SOURCE} 3000w`,
].join(', ')
const BLUR = 'https://preview.redd.it/blur.jpg?width='
const BLURRED = {
  src: `${BLUR}3000`,
  srcSet: [108, 216, 320, 640, 3000].map((width) => `${BLUR}${width} ${width}w`).join(', '),
}
const FEED = '(min-width: 620px) 588px, calc(100vw - 32px)'
const POST = '(min-width: 768px) 688px, (min-width: 640px) calc(100vw - 80px), calc(100vw - 56px)'

const picture = imageSet({ src: SOURCE, srcSet: SRC_SET, width: 3000, height: 3000 })
const options = { blurNsfw: true, now: 1_700_000_000_000 }

afterEach(cleanup)

function card(media: PostMedia, extra: { priority?: boolean; layout?: 'post' } = {}) {
  const { layout } = extra
  return render(
    <PostCard
      {...mapPostCard(postView({ media }), { ...options, ...extra })}
      {...(layout ? { layout } : {})}
    />,
  ).container
}

const imagesOf = (container: Element) => [...container.querySelectorAll('img')]

describe('an image post', () => {
  it('offers the preview sizes to the picture and its backdrop alike', () => {
    const images = imagesOf(card({ type: 'image', image: picture }))
    expect(images).toHaveLength(2)
    for (const img of images) {
      expect(img.getAttribute('srcset')).toBe(SRC_SET)
      expect(img.getAttribute('sizes')).toBe(FEED)
      expect(img.getAttribute('src')).toBe(SOURCE)
      // Set before `src`, so no browser starts on the full file first.
      const names = img.getAttributeNames()
      expect(names.indexOf('srcset')).toBeLessThan(names.indexOf('src'))
    }
  })

  it('sizes the post page to its own wider column', () => {
    const images = imagesOf(card({ type: 'image', image: picture }, { layout: 'post' }))
    expect(images.map((img) => img.getAttribute('sizes'))).toEqual([POST, POST])
  })

  it('offers the post page the full set, while a feed card keeps the card set', () => {
    const cardSrcSet = `${BASE}1080 1080w`
    const image = { ...picture, cardSrcSet, fullSrcSet: SRC_SET }
    // The imageSet helper has no separate full set, so start from one that does.
    const post = imagesOf(card({ type: 'image', image }, { layout: 'post' }))
    for (const img of post) expect(img.getAttribute('srcset')).toBe(SRC_SET)
    const feed = imagesOf(card({ type: 'image', image }))
    for (const img of feed) expect(img.getAttribute('srcset')).toBe(cardSrcSet)
  })

  it('loads the first picture at once and its backdrop lazily', () => {
    const [backdrop, photo] = imagesOf(card({ type: 'image', image: picture }, { priority: true }))
    expect(photo!.getAttribute('loading')).toBe('eager')
    expect(photo!.getAttribute('fetchpriority')).toBe('high')
    expect(backdrop!.getAttribute('loading')).toBe('lazy')
  })

  it('preloads the same file the first picture picks', () => {
    const post = postView({ media: { type: 'image', image: picture } })
    const html = renderToString(<PostCard {...mapPostCard(post, { ...options, priority: true })} />)
    const preloads = html.match(/<link rel="preload" as="image"[^>]*>/g)!
    expect(preloads).toHaveLength(1)
    expect(preloads[0]).toContain(`imageSrcSet="${SRC_SET}"`)
    expect(preloads[0]).toContain(`imageSizes="${FEED}"`)
  })

  it('falls back to the source file when Reddit sends no previews', () => {
    const bare = imageSet({ src: SOURCE, srcSet: '' })
    for (const img of imagesOf(card({ type: 'image', image: bare }))) {
      expect(img.getAttribute('src')).toBe(SOURCE)
      expect(img.hasAttribute('srcset')).toBe(false)
    }
  })

  it('offers only the renditions that show the whole picture', () => {
    const cardSrcSet = `${SOURCE} 3000w`
    for (const img of imagesOf(card({ type: 'image', image: { ...picture, cardSrcSet } }))) {
      expect(img.getAttribute('srcset')).toBe(cardSrcSet)
    }
  })

  it('keeps full screen on the full-size file', () => {
    const link = card({ type: 'image', image: picture }).querySelector('a[data-picture]')!
    expect(link.getAttribute('data-src')).toBe(SOURCE)
  })
})

describe('the other pictures on a card', () => {
  it('gives a gallery the card sizes', () => {
    const item = {
      media: { type: 'image' as const, image: picture },
      caption: null,
      outboundUrl: null,
    }
    // The server's HTML, which draws the first slides before any script runs.
    const container = document.createElement('div')
    container.innerHTML = renderToString(
      <PostCard
        {...mapPostCard(postView({ media: { type: 'gallery', items: [item, item] } }), options)}
      />,
    )
    expect(imagesOf(container).length).toBeGreaterThan(0)
    for (const img of imagesOf(container)) {
      expect(img.getAttribute('sizes')).toBe(FEED)
      expect(img.getAttribute('srcset')).toBe(SRC_SET)
    }
  })

  it('gives a gallery slide only the renditions that show the whole picture', () => {
    const cardSrcSet = `${SOURCE} 3000w`
    const item = {
      media: { type: 'image' as const, image: { ...picture, cardSrcSet } },
      caption: null,
      outboundUrl: null,
    }
    const container = document.createElement('div')
    container.innerHTML = renderToString(
      <PostCard
        {...mapPostCard(postView({ media: { type: 'gallery', items: [item, item] } }), options)}
      />,
    )
    expect(imagesOf(container).length).toBeGreaterThan(0)
    for (const img of imagesOf(container)) expect(img.getAttribute('srcset')).toBe(cardSrcSet)
  })

  it('gives a link thumbnail its preview sizes', () => {
    const container = card({
      type: 'link',
      url: 'https://example.com/story',
      domain: 'example.com',
      thumbnail: picture,
    })
    const [img] = imagesOf(container)
    expect(img!.getAttribute('srcset')).toBe(SRC_SET)
    expect(img!.getAttribute('sizes')).toBe('(min-width: 768px) 178px, 156px')
  })

  it('takes a preview, not the source, for a video poster in the card and the row', () => {
    const media: PostMedia = {
      type: 'video',
      video: {
        hls: 'https://v.redd.it/a/HLSPlaylist.m3u8',
        mp4Fallback: null,
        width: 1280,
        height: 720,
        durationSec: 30,
      },
      poster: picture,
    }
    const video = card(media).querySelector('video:not(noscript video)')!
    expect(video.getAttribute('poster')).toBe(`${BASE}960`)
    expect(mapCompactCard(postView({ media }), options).poster).toBe(`${BASE}960`)
  })

  it('takes a preview for the still of an embed', () => {
    const container = card({
      type: 'embed',
      embed: {
        provider: 'youtube',
        title: 'A video',
        iframeSrc: 'https://www.youtube.com/embed/abc',
        aspectRatio: 16 / 9,
        height: null,
        allow: '',
        sandbox: 'allow-scripts',
        originalUrl: 'https://www.youtube.com/watch?v=abc',
      },
      poster: picture,
    })
    expect(imagesOf(container).map((img) => img.getAttribute('src'))).toEqual([`${BASE}960`])
  })

  it('covers an NSFW picture with a small blurred copy and nothing sharp', () => {
    const post = postView({
      media: { type: 'image', image: { ...picture, blurred: BLURRED } },
      flags: { ...postView().flags, nsfw: true },
    })
    const { container } = render(<PostCard {...mapPostCard(post, options)} />)
    const cover = container.querySelector('summary img')!
    expect(cover.getAttribute('src')).toBe(`${BLUR}320`)
    expect(cover.outerHTML).not.toContain('p.jpg')
  })
})
