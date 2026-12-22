// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GifMedia } from '@/components/design/media/gif-media'
import { EmbedPreview } from '@/components/design/post/embed-preview'
import { PostCard } from '@/components/design/post/post-card'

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

const HREF = '/r/PugLife/comments/abc/our_pug_learned_to_open_the_back_door'
const WATCH = 'https://video.example/watch?v=sample'

const base = {
  commentCount: '84',
  commentLabel: '84 comments',
  community: { href: '/r/PugLife', name: 'PugLife' },
  dateTime: '2026-12-15T12:00:00.000Z',
  href: HREF,
  more: <button type="button">More</button>,
  postId: 'abc',
  save: <button type="button">Save</button>,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  title: 'Our pug learned to open the back door',
  vote: <button type="button">Vote</button>,
}

function embed(aspectRatio = 16 / 9) {
  return {
    kind: 'embed',
    embed: {
      aspectRatio,
      blurred: '/embed-blurred.jpg',
      view: (
        <EmbedPreview
          aspectRatio={aspectRatio}
          cover="/embed-cover.jpg"
          href={WATCH}
          label="Pug at the door"
          player={{ allow: '', sandbox: '', src: 'https://player.example/embed', title: 'Player' }}
        />
      ),
    },
  } as const
}

function gif() {
  return {
    kind: 'gif',
    gif: {
      blurred: '/gif-blurred.jpg',
      height: 9,
      view: (
        <GifMedia
          alt="A pug opening a door"
          clip="/pug.mp4"
          height={9}
          poster="/pug.jpg"
          width={16}
        />
      ),
      width: 16,
    },
  } as const
}

const crosspost = {
  comments: '3 comments',
  community: { href: '/r/DogTraining', name: 'DogTraining' },
  dateTime: '2026-12-15T09:00:00.000Z',
  href: '/r/DogTraining/comments/xyz/our_pug_learned_to_open_the_back_door',
  time: '5 hr. ago',
  title: 'Our pug learned to open the back door',
  upvotes: '101 upvotes',
}

describe('post card embed', () => {
  it('draws the preview in the card, in its own box and not in the picture box', () => {
    const { container } = render(<PostCard {...base} {...embed()} />)
    const link = screen.getByRole('link', { name: 'Play video: Pug at the door' })
    expect(link.getAttribute('href')).toBe(WATCH)
    expect(container.querySelector('details')).toBeNull()
    expect(link.closest('[class*="media"]')).toBeNull()
    expect(screen.getByRole('link', { name: base.title }).getAttribute('href')).toBe(HREF)
  })

  it('gives the box the preview shape, so a cover holds the same height', () => {
    const { container } = render(<PostCard {...base} {...embed(9 / 16)} />)
    const box = container.querySelector<HTMLElement>('[class*="embedBox"]')!
    expect(box.style.aspectRatio).toBe(`${9 / 16} / 1`)
  })

  it('requests nothing from the provider before a tap', () => {
    const { container } = render(<PostCard {...base} {...embed()} />)
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('holds the preview in a closed details behind a View button when gated', () => {
    const { container } = render(<PostCard {...base} {...embed()} gate nsfw />)
    const details = container.querySelector('details')!
    expect(details.open).toBe(false)
    expect(within(container).getByText('View NSFW content')).toBeTruthy()
    expect(details.querySelector('summary img')!.getAttribute('src')).toContain('embed-blurred')
    const view = details.querySelector('[class*="slotView"]')!
    expect(view.contains(screen.getByRole('link', { name: 'Play video: Pug at the door' }))).toBe(
      true,
    )
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('shows a plain dark cover when there is no blurred copy', () => {
    const { container } = render(
      <PostCard
        {...base}
        embed={{ aspectRatio: 16 / 9, view: embed().embed.view }}
        gate
        kind="embed"
        spoiler
      />,
    )
    expect(container.querySelector('summary img')).toBeNull()
    expect(within(container).getByText('View spoiler')).toBeTruthy()
  })

  it.each(['removed', 'deleted'] as const)('shows the notice and no embed when %s', (removal) => {
    const { container } = render(<PostCard {...base} {...embed()} removal={removal} />)
    expect(screen.getByText(`Post ${removal}`)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('link', { name: /Play video/ })).toBeNull()
  })

  it('draws the embed inside the original post box of a crosspost', () => {
    const { container } = render(<PostCard {...base} {...embed()} crosspost={crosspost} />)
    const box = container.querySelector<HTMLElement>('[aria-label="Original post"]')!
    expect(within(box).getByRole('link', { name: 'Play video: Pug at the door' })).toBeTruthy()
  })
})

describe('post card gif', () => {
  it('draws the GIF in the card, in its own box and not in the picture box', () => {
    const { container } = render(<PostCard {...base} {...gif()} />)
    const label = screen.getByRole('button', { name: /GIF$/ })
    expect(container.querySelector('details')).toBeNull()
    expect(label.closest('[class*="media"]')).toBeNull()
    expect(screen.getByRole('link', { name: base.title }).getAttribute('href')).toBe(HREF)
  })

  it('gives the box the clip shape, so a cover holds the same height', () => {
    const { container } = render(<PostCard {...base} {...gif()} />)
    const box = container.querySelector<HTMLElement>('[class*="gifBox"]')!
    expect(box.style.aspectRatio).toBe('16 / 9')
  })

  it('holds the GIF in a closed details behind a View button when gated', () => {
    const { container } = render(<PostCard {...base} {...gif()} gate nsfw />)
    const details = container.querySelector('details')!
    expect(details.open).toBe(false)
    expect(within(container).getByText('View NSFW content')).toBeTruthy()
    expect(details.querySelector('summary img')!.getAttribute('src')).toContain('gif-blurred')
    const view = details.querySelector('[class*="slotView"]')!
    expect(view.querySelector('video')).not.toBeNull()
    expect(view.querySelector('video')!.hasAttribute('src')).toBe(false)
  })

  it.each(['removed', 'deleted'] as const)('shows the notice and no GIF when %s', (removal) => {
    const { container } = render(<PostCard {...base} {...gif()} removal={removal} />)
    expect(screen.getByText(`Post ${removal}`)).toBeTruthy()
    expect(container.querySelector('video, img')).toBeNull()
    expect(screen.queryByRole('button', { name: /GIF$/ })).toBeNull()
  })

  it('draws the GIF inside the original post box of a crosspost', () => {
    const { container } = render(<PostCard {...base} {...gif()} crosspost={crosspost} />)
    const box = container.querySelector<HTMLElement>('[aria-label="Original post"]')!
    expect(within(box).getByRole('button', { name: /GIF$/ })).toBeTruthy()
  })
})
