// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PostCard } from '@/components/design/post-card'
import { mapPostCard, previewText, type MapPostCardOptions } from '@/components/feed/map-post-card'
import type { EmbedView, PostMedia, PostView } from '@/lib/view-models'
import { blurred, html, imageSet, postView } from '@/tests/helpers/views'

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

const NOW = 1_700_000_000_000 + 3 * 3600_000
const options: MapPostCardOptions = { blurNsfw: false, now: NOW }

function show(post: PostView, extra: Partial<MapPostCardOptions> = {}) {
  return render(<PostCard {...mapPostCard(post, { ...options, ...extra })} />)
}

const youtube: EmbedView = {
  provider: 'youtube',
  title: 'A clip',
  iframeSrc: 'https://www.youtube-nocookie.com/embed/abc',
  aspectRatio: 16 / 9,
  height: null,
  allow: 'autoplay',
  sandbox: 'allow-scripts',
  originalUrl: 'https://www.youtube.com/watch?v=abc',
}

describe('previewText', () => {
  it('drops tags, reads entities once, and folds spaces', () => {
    expect(
      previewText(html('<p>Tom &amp; Jerry &lt;3</p><p>it&#39;s &#x41; &quot;ok&quot;</p>')),
    ).toBe('Tom & Jerry <3 it\'s A "ok"')
  })

  it('leaves inline spoilers out, as the live card hides them', () => {
    expect(
      previewText(
        html('<p>The butler <span class="md-spoiler-text" tabindex="0">did it</span> again</p>'),
      ),
    ).toBe('The butler again')
  })

  it('leaves an unknown or impossible entity as written', () => {
    expect(previewText(html('<p>&bogus; &#99999999;</p>'))).toBe('&bogus; &#99999999;')
  })

  it('has nothing for a missing or empty body', () => {
    expect(previewText(null)).toBeUndefined()
    expect(previewText(html('<p> </p>'))).toBeUndefined()
  })

  it('stops at a length the card can clamp', () => {
    expect(previewText(html(`<p>${'a'.repeat(5000)}</p>`))).toHaveLength(1000)
  })
})

describe('text posts', () => {
  it('shows the title as the link to the post, the age, the preview and a disabled score', () => {
    const post = postView({
      body: html('<p>Hello &amp; welcome</p>'),
      createdUtc: 1_700_000_000,
      numComments: 1234,
      score: 1500,
    })
    show(post)
    const link = screen.getByRole('link', { name: 'A post' })
    expect(link.getAttribute('href')).toBe('/r/pics/comments/abc/a_post')
    expect(screen.getByText('3 hr. ago')).toBeTruthy()
    expect(screen.getByText('Hello & welcome')).toBeTruthy()
    expect(screen.getByRole('link', { name: '1.2K comments' })).toBeTruthy()
    const vote = screen.getByRole('group', { name: 'Vote' })
    expect(within(vote).getByText('1.5K')).toBeTruthy()
    for (const button of within(vote).getAllByRole('button')) {
      expect((button as HTMLButtonElement).disabled).toBe(true)
    }
    expect(screen.getByRole('time').getAttribute('datetime')).toBe('2023-11-14T22:13:20.000Z')
  })

  it('names a post with no comments and no text', () => {
    show(postView({ numComments: 0 }))
    expect(screen.getByRole('link', { name: '0 comments' })).toBeTruthy()
  })

  it('says a hidden score with a dot, and marks the vote the reader cast', () => {
    show(postView({ hideScore: true, likes: 1 }))
    const vote = screen.getByRole('group', { name: 'Vote' })
    expect(within(vote).getByText('•')).toBeTruthy()
    expect(within(vote).getByRole('button', { name: 'Upvote post, score hidden' })).toBeTruthy()
  })

  it('reads a downvote', () => {
    show(postView({ likes: -1 }))
    expect(screen.getByRole('group', { name: 'Vote' })).toBeTruthy()
  })

  it('opens room for the save, share and more slots, and leaves them out until given', () => {
    const { rerender } = show(postView())
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull()
    rerender(
      <PostCard
        {...mapPostCard(postView(), {
          ...options,
          slots: {
            more: <button type="button">More</button>,
            save: <button type="button">Save</button>,
            share: <button type="button">Share</button>,
            vote: <button type="button">Vote now</button>,
          },
        })}
      />,
    )
    for (const name of ['Save', 'Share', 'More', 'Vote now']) {
      expect(screen.getByRole('button', { name })).toBeTruthy()
    }
    expect(screen.queryByRole('group', { name: 'Vote' })).toBeNull()
  })
})

describe('the community', () => {
  it('uses its picture when the feed asked for it, else the default icon in its color', () => {
    const { container, rerender } = show(
      postView({
        communityIcon: 'https://styles.redditmedia.com/i.png',
        communityColor: '#ff4500',
      }),
    )
    expect(container.querySelector('img[src*="i.png"]')).not.toBeNull()
    rerender(<PostCard {...mapPostCard(postView({ communityColor: '#ff4500' }), options)} />)
    expect(container.querySelector('img[src*="i.png"]')).toBeNull()
    expect(container.querySelector('[style*="color"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: /r\/pics/ }).getAttribute('href')).toBe('/r/pics')
  })
})

describe('image posts', () => {
  const image = (width = 640, height = 480): PostMedia => ({
    type: 'image',
    image: imageSet({ width, height, blurred }),
  })

  it('shows the picture with the title as its description', () => {
    const { container } = show(postView({ media: image() }))
    expect(container.querySelector('img[alt="A post"]')).not.toBeNull()
    expect(container.querySelector('[style*="aspect-ratio: 640 / 480"]')).not.toBeNull()
  })

  it('draws a 16 by 9 box when the size is missing', () => {
    const { container } = show(postView({ media: image(0, 0) }))
    expect(container.querySelector('[style*="aspect-ratio: 16 / 9"]')).not.toBeNull()
  })

  it('covers a spoiler, and an NSFW post only while the reader blurs them', () => {
    const nsfw = postView({
      media: image(),
      flags: { nsfw: true, spoiler: false, stickied: false, locked: false, archived: false },
    })
    const { rerender } = show(nsfw)
    expect(screen.queryByText('View NSFW content')).toBeNull()
    rerender(<PostCard {...mapPostCard(nsfw, { ...options, blurNsfw: true })} />)
    expect(screen.getByText('View NSFW content')).toBeTruthy()
    rerender(
      <PostCard
        {...mapPostCard(
          postView({
            media: image(),
            flags: { nsfw: false, spoiler: true, stickied: false, locked: false, archived: false },
          }),
          options,
        )}
      />,
    )
    expect(screen.getByText('View spoiler')).toBeTruthy()
  })
})

describe('video posts', () => {
  const video = (mp4Fallback: string | null): PostMedia => ({
    type: 'video',
    video: {
      hls: 'https://v.redd.it/x/HLSPlaylist.m3u8',
      mp4Fallback,
      width: 720,
      height: 1280,
      durationSec: 10,
    },
    poster: imageSet({ src: 'https://preview.redd.it/poster.jpg', blurred }),
  })

  it('plays the stream first and the silent file after it, with the poster', () => {
    const { container } = show(postView({ media: video('https://v.redd.it/x/DASH_480.mp4') }))
    const sources = [...container.querySelectorAll('video source')]
    expect(sources.map((source) => source.getAttribute('src'))).toEqual([
      'https://v.redd.it/x/HLSPlaylist.m3u8',
      'https://v.redd.it/x/DASH_480.mp4',
    ])
    expect(container.querySelector('video')?.getAttribute('poster')).toBe(
      'https://preview.redd.it/poster.jpg',
    )
    expect(container.querySelector('[style*="aspect-ratio: 720 / 1280"]')).not.toBeNull()
  })

  it('keeps the poster and the files unrequested behind a cover', () => {
    const { container } = show(
      postView({
        media: video(null),
        flags: { nsfw: false, spoiler: true, stickied: false, locked: false, archived: false },
      }),
    )
    const player = container.querySelector('video')!
    expect(player.getAttribute('poster')).toBeNull()
    expect(player.getAttribute('preload')).toBe('none')
    expect(container.querySelectorAll('video source')).toHaveLength(1)
  })
})

describe('gallery posts', () => {
  it('opens the post from every picture and carries captions, links and every kind of slide', () => {
    const media: PostMedia = {
      type: 'gallery',
      items: [
        {
          media: { type: 'image', image: imageSet({ blurred }) },
          caption: 'First',
          outboundUrl: 'https://www.example.com/shop',
        },
        {
          media: { type: 'image', image: imageSet({ width: 0, height: 0 }) },
          caption: null,
          outboundUrl: null,
        },
        {
          media: {
            type: 'animated',
            loop: { mp4: 'https://i.redd.it/loop.mp4', width: 320, height: 240 },
            gif: null,
            poster: null,
          },
          caption: null,
          outboundUrl: null,
        },
        {
          media: {
            type: 'video',
            video: {
              hls: 'https://v.redd.it/y/HLS.m3u8',
              mp4Fallback: null,
              width: 1,
              height: 1,
              durationSec: null,
            },
            poster: null,
          },
          caption: null,
          outboundUrl: null,
        },
        {
          media: { type: 'animated', loop: null, gif: null, poster: null },
          caption: null,
          outboundUrl: null,
        },
      ],
    }
    const { container } = show(postView({ media }))
    const slides = container.querySelectorAll('[aria-roledescription="slide"]')
    expect(slides).toHaveLength(5)
    const links = [...container.querySelectorAll('[aria-roledescription="slide"] a')].map((a) =>
      a.getAttribute('href'),
    )
    expect(links.filter((href) => href === '/r/pics/comments/abc/a_post')).toHaveLength(2)
    expect(container.querySelector('p[title="First"]')).not.toBeNull()
    expect(screen.getByRole('link', { name: 'example.com' }).getAttribute('href')).toBe(
      'https://www.example.com/shop',
    )
    expect(container.querySelectorAll('video').length).toBeGreaterThanOrEqual(2)
  })

  it('draws an empty gallery without breaking the card', () => {
    show(postView({ media: { type: 'gallery', items: [] } }))
    expect(screen.getByRole('link', { name: 'A post' })).toBeTruthy()
  })

  it('names an outbound link by its address when it has no host', () => {
    const media: PostMedia = {
      type: 'gallery',
      items: [
        {
          media: { type: 'image', image: imageSet() },
          caption: null,
          outboundUrl: 'mailto:someone@example.com',
        },
      ],
    }
    show(postView({ media }))
    expect(screen.getByRole('link', { name: 'mailto:someone@example.com' })).toBeTruthy()
  })
})

describe('embed posts', () => {
  it('plays in place from the preview, with the provider badge and the original page as its link', () => {
    const media: PostMedia = {
      type: 'embed',
      embed: youtube,
      poster: imageSet({ src: 'https://preview.redd.it/e.jpg', blurred }),
    }
    const { container } = show(postView({ media }))
    const play = screen.getByRole('link', { name: 'Play video: A post' })
    expect(play.getAttribute('href')).toBe('https://www.youtube.com/watch?v=abc')
    expect(container.querySelector('img[src*="e.jpg"]')).not.toBeNull()
  })

  it('uses a plain play badge for other providers and a 16 by 9 box for a missing ratio', () => {
    const media: PostMedia = {
      type: 'embed',
      embed: { ...youtube, provider: 'vimeo', aspectRatio: 0 },
      poster: null,
    }
    const { container } = show(postView({ media }))
    expect(container.querySelector('[style*="aspect-ratio: 1.77"]')).not.toBeNull()
  })

  it('opens a fixed-height player, such as audio, as a link to the original', () => {
    const media: PostMedia = {
      type: 'embed',
      embed: {
        ...youtube,
        provider: 'spotify',
        height: 152,
        originalUrl: 'https://open.spotify.com/track/1',
      },
      poster: imageSet({ src: 'https://preview.redd.it/s.jpg' }),
    }
    const { container } = show(postView({ media }))
    expect(screen.queryByRole('link', { name: /Play video/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'https://open.spotify.com/track/1' })).toBeTruthy()
    expect(container.querySelector('img[src*="s.jpg"]')).not.toBeNull()
  })
})

describe('GIF posts', () => {
  it('plays a clip', () => {
    const media: PostMedia = {
      type: 'animated',
      loop: { mp4: 'https://i.redd.it/loop.mp4', width: 480, height: 270 },
      gif: null,
      poster: imageSet({ src: 'https://preview.redd.it/p.jpg', blurred }),
    }
    const { container } = show(postView({ media }))
    expect(screen.getByRole('button', { name: 'Pause GIF' })).toBeTruthy()
    expect(container.querySelector('[style*="aspect-ratio: 480 / 270"]')).not.toBeNull()
  })

  it('shows an animated picture when there is no clip', () => {
    const media: PostMedia = {
      type: 'animated',
      loop: null,
      gif: imageSet({ src: 'https://i.redd.it/a.gif', width: 0, height: 0 }),
      poster: null,
    }
    const { container } = show(postView({ media }))
    expect(container.querySelector('img[alt="A post"]')).not.toBeNull()
    expect(container.querySelector('[style*="aspect-ratio: 16 / 9"]')).not.toBeNull()
  })

  it('falls back to a text post when there is no file at all', () => {
    const { container } = show(
      postView({ media: { type: 'animated', loop: null, gif: null, poster: null } }),
    )
    expect(container.querySelector('video, picture')).toBeNull()
    expect(screen.getByRole('link', { name: 'A post' })).toBeTruthy()
  })
})

describe('covered GIF and embed posts', () => {
  const spoiler = { nsfw: false, spoiler: true, stickied: false, locked: false, archived: false }

  it.each([
    [
      'a GIF',
      {
        type: 'animated',
        loop: { mp4: 'https://i.redd.it/loop.mp4', width: 480, height: 270 },
        gif: null,
        poster: imageSet({ src: 'https://preview.redd.it/p.jpg', blurred }),
      } satisfies PostMedia,
      'button[aria-label="Pause GIF"]',
    ],
    [
      'an embed',
      { type: 'embed', embed: youtube, poster: imageSet({ blurred }) } satisfies PostMedia,
      'a[aria-label="Play video: A post"]',
    ],
  ])(
    'keeps %s in a closed cover, so nothing loads or plays before the reveal',
    (_name, media, inside) => {
      const { container } = show(postView({ media, flags: spoiler }))
      const cover = container.querySelector('details')!
      expect(cover.open).toBe(false)
      expect(cover.querySelector(inside)).not.toBeNull()
      for (const found of container.querySelectorAll(inside))
        expect(found.closest('details')).toBe(cover)
    },
  )
})

describe('link posts', () => {
  const link = (thumbnail: ReturnType<typeof imageSet> | null): PostMedia => ({
    type: 'link',
    url: 'https://example.com/article',
    domain: 'example.com',
    thumbnail,
  })

  it('shows the address and its thumbnail', () => {
    const { container } = show(
      postView({
        media: link(imageSet({ src: 'https://b.thumbs.redditmedia.com/t.jpg', blurred })),
      }),
    )
    expect(
      screen
        .getAllByRole('link', { hidden: true })
        .some((a) => a.getAttribute('href') === 'https://example.com/article'),
    ).toBe(true)
    expect(container.querySelector('img[src*="t.jpg"]')).not.toBeNull()
  })

  it('gives the address the full width when there is no thumbnail', () => {
    const { container } = show(postView({ media: link(null) }))
    expect(screen.getByRole('link', { name: 'https://example.com/article' })).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('crossposts', () => {
  const crossposted = (overrides: Partial<NonNullable<PostView['crosspostFrom']>> = {}) =>
    postView({
      title: 'My share',
      crosspostFrom: {
        subreddit: 'orig',
        author: 'someone',
        permalink: '/r/orig/comments/zzz/the_original',
        title: 'The original',
        createdUtc: 1_700_000_000 + 3600,
        score: 101,
        hideScore: false,
        numComments: 3,
        ...overrides,
      },
    })

  it("shows the original's community, age, title and counts above the shared post's own link", () => {
    show(crossposted())
    const box = screen.getByRole('group', { name: 'Original post' })
    expect(within(box).getByRole('link', { name: 'r/orig' }).getAttribute('href')).toBe('/r/orig')
    expect(within(box).getByRole('link', { name: 'The original' }).getAttribute('href')).toBe(
      '/r/orig/comments/zzz/the_original',
    )
    expect(within(box).getByText('2 hr. ago')).toBeTruthy()
    expect(within(box).getByText('101 upvotes')).toBeTruthy()
    expect(within(box).getByText('3 comments')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'My share' }).getAttribute('href')).toBe(
      '/r/pics/comments/abc/a_post',
    )
  })

  it("doesn't print a hidden score", () => {
    show(crossposted({ hideScore: true }))
    expect(screen.getByText('Score hidden')).toBeTruthy()
  })

  it('counts nothing for an original whose counts are missing', () => {
    show(crossposted({ score: undefined, numComments: undefined }))
    expect(screen.getByText('0 upvotes')).toBeTruthy()
    expect(screen.getByText('0 comments')).toBeTruthy()
  })

  it('draws the post alone when the original has no title or time to show', () => {
    show(
      postView({
        crosspostFrom: { subreddit: 'orig', author: null, permalink: '/r/orig/comments/zzz/o' },
      }),
    )
    expect(screen.queryByRole('group', { name: 'Original post' })).toBeNull()
  })
})

describe('removed posts and marks', () => {
  it.each(['removed', 'deleted'] as const)(
    'shows a %s post as a notice, with no author needed',
    (removal) => {
      show(postView({ author: null, removal, body: null }))
      expect(screen.getByText(`Post ${removal}`)).toBeTruthy()
    },
  )

  it('marks NSFW, spoiler, pinned, locked, archived posts and moderator posts', () => {
    const { container } = show(
      postView({
        flags: { nsfw: true, spoiler: true, stickied: true, locked: true, archived: true },
        distinguished: 'moderator',
      }),
    )
    expect(screen.getByText('NSFW')).toBeTruthy()
    expect(screen.getByText('Spoiler')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Stickied post' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Locked post' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Archived post' })).toBeTruthy()
    expect(container.textContent).toContain('MOD')
  })

  it('draws flair with its colors', () => {
    show(
      postView({
        flair: {
          text: 'Question',
          parts: [{ kind: 'text', text: 'Question' }],
          backgroundColor: '#fff07d',
          textColor: 'dark',
        },
      }),
    )
    expect(screen.getByText('Question')).toBeTruthy()
  })
})
