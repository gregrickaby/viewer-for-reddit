// @vitest-environment happy-dom
import { cleanup } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'
import { mapPostCard } from '@/components/feed/map-post-card'
import { PostBodyText } from '@/components/thread/post-body'
import { inlineMedia } from '@/lib/media/inline'
import type { PostMedia } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, imageSet, postView } from '@/tests/helpers/views'

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    addEventListener() {},
    matches: false,
    removeEventListener() {},
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const image: PostMedia = { type: 'image', image: imageSet() }
const gallery: PostMedia = {
  type: 'gallery',
  items: [{ caption: null, outboundUrl: null, media: { type: 'image', image: imageSet() } }],
}
const spoiler = { nsfw: false, spoiler: true, stickied: false, locked: false, archived: false }

function pictures(media: PostMedia, priority: boolean, gated = false) {
  const post = postView({ media, ...(gated ? { flags: spoiler } : {}) })
  const card = mapPostCard(post, { blurNsfw: false, now: 1_700_000_000_000, priority })
  const page = document.createElement('div')
  page.innerHTML = renderToString(<PostCard {...card} />)
  return page.querySelectorAll('img[loading="eager"], img[fetchpriority="high"]')
}

describe('the first picture on a page', () => {
  it('loads at once and with high priority, for a single image as for a gallery', () => {
    const [first] = pictures(image, true)
    expect(first?.getAttribute('loading')).toBe('eager')
    expect(first?.getAttribute('fetchpriority')).toBe('high')
  })

  it('loads a gallery at the top the same way', () => {
    expect(pictures(gallery, true).length).toBeGreaterThan(0)
  })

  it('is the only one on a feed that is eager', () => {
    const page = document.createElement('div')
    page.innerHTML = renderToString(
      <>
        {['one', 'two', 'three'].map((id, index) => (
          <PostCard
            key={id}
            {...mapPostCard(postView({ id, media: image }), {
              blurNsfw: false,
              now: 1_700_000_000_000,
              priority: index === 0,
            })}
          />
        ))}
      </>,
    )
    expect(page.querySelectorAll('img[fetchpriority="high"]')).toHaveLength(1)
    expect(page.querySelectorAll('img[loading="eager"]')).toHaveLength(1)
  })

  it('stays lazy further down the page', () => {
    expect(pictures(image, false)).toHaveLength(0)
  })

  it.each([
    ['an image', image],
    ['a gallery', gallery],
  ])('is not fetched early behind a cover: %s', (_, media) => {
    expect(pictures(media, true, true)).toHaveLength(0)
  })
})

describe('a loop in a covered post body', () => {
  const body = html(
    inlineMedia(
      '<p><a href="https://i.imgur.com/abc1234.mp4">https://i.imgur.com/abc1234.mp4</a></p>',
      {},
    ),
  )

  it('asks for nothing before Show, and can still be played without JavaScript', async () => {
    const out = await renderServer(<PostBodyText html={body} reveal="nsfw" />)
    const video = out.match(/<video [^>]*>/)![0]
    expect(video).toContain('preload="none"')
    expect(video).toContain('controls')
    expect(video).not.toContain('autoplay')
    expect(video).not.toContain('poster')
  })

  it('loops by itself, with controls to pause it, when nothing covers it', async () => {
    const out = await renderServer(<PostBodyText html={body} reveal={null} />)
    expect(out.match(/<video [^>]*>/)![0]).toMatch(/autoplay[^>]*controls|controls[^>]*autoplay/)
  })
})
