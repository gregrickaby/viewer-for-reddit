// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Gallery, type GalleryItem } from '@/components/design/media/gallery'
import { PostCard } from '@/components/design/post/post-card'

afterEach(cleanup)

const HREF = '/r/PugLife/comments/abc/our_pug_learned_to_open_the_back_door'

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

function items(href: string): GalleryItem[] {
  return ['one', 'two', 'three'].map((name) => ({
    href,
    image: { alt: `Pug ${name}`, height: 300, src: `/${name}.jpg`, width: 400 },
    key: name,
  }))
}

function gallery(href = HREF) {
  return {
    kind: 'gallery',
    gallery: {
      blurred: '/pug-blurred.jpg',
      view: <Gallery items={items(href)} label="Pictures of the pug" />,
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

describe('post card gallery', () => {
  it('draws the gallery in the card, in a fixed box, with picture links to the post', () => {
    const { container } = render(<PostCard {...base} {...gallery()} />)
    const group = screen.getByRole('group', { name: 'Pictures of the pug' })
    expect(group.getAttribute('aria-roledescription')).toBe('carousel')
    expect(screen.getByRole('button', { name: 'Next page' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Pug one' }).getAttribute('href')).toBe(HREF)
    expect(container.querySelector('details')).toBeNull()
  })

  it('keeps the title link and the action row', () => {
    render(<PostCard {...base} {...gallery()} />)
    expect(screen.getByRole('link', { name: base.title }).getAttribute('href')).toBe(HREF)
    expect(screen.getByRole('link', { name: '84 comments' })).toBeTruthy()
  })

  it('holds the gallery in a closed details behind a View button when gated', () => {
    const { container } = render(<PostCard {...base} {...gallery()} gate nsfw />)
    const details = container.querySelector('details')!
    expect(details.open).toBe(false)
    expect(within(container).getByText('View NSFW content')).toBeTruthy()
    expect(details.contains(screen.getByRole('group', { name: 'Pictures of the pug' }))).toBe(true)
    const cover = details.querySelector('summary img')!
    expect(cover.getAttribute('src')).toContain('pug-blurred')
    expect(container.querySelectorAll('img[src="/one.jpg"]').length).toBeLessThanOrEqual(2)
    for (const img of container.querySelectorAll('img')) {
      expect(img.getAttribute('src')).not.toBe('/two.jpg')
    }
  })

  it('shows a plain dark cover when there is no blurred copy', () => {
    const { container } = render(
      <PostCard
        {...base}
        gallery={{ view: <Gallery items={items(HREF)} label="Pictures of the pug" /> }}
        gate
        kind="gallery"
        spoiler
      />,
    )
    expect(container.querySelector('summary img')).toBeNull()
    expect(within(container).getByText('View spoiler')).toBeTruthy()
  })

  it.each(['removed', 'deleted'] as const)('shows the notice and no gallery when %s', (removal) => {
    const { container } = render(<PostCard {...base} {...gallery()} removal={removal} />)
    expect(screen.getByText(`Post ${removal}`)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Pictures of the pug' })).toBeNull()
  })

  it('draws the gallery inside the original post box of a crosspost, opening the shared post', () => {
    const { container } = render(<PostCard {...base} {...gallery()} crosspost={crosspost} />)
    const box = container.querySelector('[aria-label="Original post"]')!
    const group = within(box as HTMLElement).getByRole('group', { name: 'Pictures of the pug' })
    expect(group).toBeTruthy()
    expect(
      within(box as HTMLElement)
        .getByRole('link', { name: 'Pug one' })
        .getAttribute('href'),
    ).toBe(HREF)
    expect(
      within(box as HTMLElement)
        .getByRole('heading', { name: crosspost.title })
        .querySelector('a')!
        .getAttribute('href'),
    ).toBe(crosspost.href)
  })

  it('leaves the view empty when the gallery has no items, so the style can hide the box', () => {
    const { container } = render(
      <PostCard
        {...base}
        gallery={{ view: <Gallery items={[]} label="Pictures of the pug" /> }}
        kind="gallery"
      />,
    )
    const view = container.querySelector('[class*="slotView"]')!
    expect(view.childElementCount).toBe(0)
    expect(screen.queryByRole('group', { name: 'Pictures of the pug' })).toBeNull()
  })
})
