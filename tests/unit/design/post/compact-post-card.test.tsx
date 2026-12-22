// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CompactPostCard } from '@/components/design/post/compact-post-card'

afterEach(cleanup)

const base = {
  commentCount: '84',
  commentLabel: '84 comments',
  community: { href: '/r/PlantClinic', name: 'PlantClinic' },
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/PlantClinic/comments/abc/repotting_a_rootbound_fern',
  more: <button type="button">More</button>,
  postId: 'abc',
  save: <button type="button">Save</button>,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  title: 'Repotting a rootbound fern',
  vote: <button type="button">Vote</button>,
}

const image = { alt: 'A black puppy', height: 3, src: '/sharp.jpg', width: 4 }

describe('compact post card', () => {
  it('is an article named by its title, and the title links to the post', () => {
    render(<CompactPostCard {...base} kind="text" />)
    const article = screen.getByRole('article', { name: 'Repotting a rootbound fern' })
    const heading = within(article).getByRole('heading', { level: 2 })
    expect(within(heading).getByRole('link').getAttribute('href')).toBe(base.href)
  })

  it('shows the community and the time as a machine-readable date', () => {
    const { container } = render(<CompactPostCard {...base} kind="text" />)
    expect(screen.getByRole('link', { name: 'r/PlantClinic' }).getAttribute('href')).toBe(
      '/r/PlantClinic',
    )
    expect(container.querySelector('time')!.getAttribute('datetime')).toBe(base.dateTime)
  })

  it('shows the vote, the comments link, Save, Share and More in the action row', () => {
    const { container } = render(<CompactPostCard {...base} kind="text" />)
    const row = container.querySelector('footer')!
    for (const name of ['Vote', 'Save', 'Share', 'More']) {
      expect(within(row).getByRole('button', { name })).toBeTruthy()
    }
    const comments = within(row).getByRole('link', { name: '84 comments' })
    expect(comments.getAttribute('href')).toBe(base.href)
  })

  it('draws the NSFW and Spoiler marks under the title', () => {
    render(<CompactPostCard {...base} kind="text" nsfw spoiler />)
    expect(screen.getByText('NSFW')).toBeTruthy()
    expect(screen.getByText('Spoiler')).toBeTruthy()
  })

  describe('thumbnail', () => {
    it('is the post thumbnail, a small picture and not the full one', () => {
      const { container } = render(
        <CompactPostCard {...base} image={image} kind="image" thumb={{ src: '/small.jpg' }} />,
      )
      const thumb = container.querySelector('[data-thumbnail] img')!
      expect(thumb.getAttribute('src')).toContain('small.jpg')
    })

    it('is a placeholder box with no picture for a text post', () => {
      const { container } = render(<CompactPostCard {...base} kind="text" preview="Roots." />)
      const box = container.querySelector('[data-thumbnail]')!
      expect(box.getAttribute('data-placeholder')).toBe('')
      expect(box.querySelector('img')).toBeNull()
      expect(box.querySelector('svg')).toBeTruthy()
    })

    it('names the site on a link post, and opens the link from the picture', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          kind="link"
          thumb={{ src: '/page.jpg' }}
          url="https://www.example.com/story"
        />,
      )
      const box = container.querySelector('[data-thumbnail]')!
      expect(box.textContent).toContain('example.com')
      expect(box.closest('a')?.getAttribute('href') ?? box.getAttribute('href')).toBe(
        'https://www.example.com/story',
      )
    })

    it('shows the duration of a video and the count of a gallery', () => {
      const { container, rerender } = render(
        <CompactPostCard
          {...base}
          duration="0:37"
          kind="video"
          thumb={{ src: '/poster.jpg' }}
          video={{ height: 9, player: <p>Player</p>, width: 16 }}
        />,
      )
      expect(container.querySelector('[data-thumbnail]')!.textContent).toContain('0:37')
      rerender(
        <CompactPostCard
          {...base}
          gallery={{ view: <p>Gallery</p> }}
          galleryCount={4}
          kind="gallery"
          thumb={{ src: '/first.jpg' }}
        />,
      )
      expect(container.querySelector('[data-thumbnail]')!.textContent).toContain('4')
    })

    it('keeps the duration badge on the placeholder of a video with no picture', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          duration="0:37"
          kind="video"
          video={{ height: 9, player: <p>Player</p>, width: 16 }}
        />,
      )
      const box = container.querySelector('[data-thumbnail]')!
      expect(box.getAttribute('data-placeholder')).toBe('')
      expect(box.hasAttribute('data-text')).toBe(false)
      expect(box.textContent).toContain('0:37')
    })

    it('puts the gallery icon before the count', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          gallery={{ view: <p>Gallery</p> }}
          galleryCount={4}
          kind="gallery"
          thumb={{ src: '/first.jpg' }}
        />,
      )
      const badge = container.querySelector('[data-thumbnail] span[aria-hidden="true"]')!
      expect(badge.firstElementChild!.tagName.toLowerCase()).toBe('svg')
      expect(badge.textContent).toBe('4')
    })

    it('never loads the sharp picture behind a cover', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          gate
          image={image}
          kind="image"
          nsfw
          thumb={{ blurred: '/blurred.jpg', src: '/sharp-thumb.jpg' }}
        />,
      )
      const thumb = container.querySelector('[data-thumbnail]')!
      expect(thumb.innerHTML).not.toContain('sharp-thumb')
      expect(thumb.innerHTML).toContain('blurred.jpg')
    })
  })

  describe('expand button', () => {
    it('is a closed disclosure for an image, with the picture after the action row', () => {
      const { container } = render(
        <CompactPostCard {...base} image={image} kind="image" thumb={{ src: '/t.jpg' }} />,
      )
      const details = container.querySelector('details')!
      expect(details.open).toBe(false)
      const summary = details.querySelector('summary')!
      expect(summary.textContent).toContain('Expand post')
      const panel = container.querySelector('#post-media-abc')!
      expect(summary.getAttribute('aria-controls')).toBe('post-media-abc')
      expect(panel.querySelector('img[alt="A black puppy"]')).toBeTruthy()
      expect(details.contains(panel)).toBe(false)
    })

    it('reads in the order it looks: expand, vote, comments, Save, Share, More, then the media', () => {
      const { container } = render(<CompactPostCard {...base} image={image} kind="image" />)
      const stops = [
        ...container.querySelectorAll('summary, footer a, footer button, #post-media-abc img'),
      ].map(
        (node) =>
          `${node.tagName}:${node.getAttribute('alt') ?? node.getAttribute('aria-label') ?? node.textContent}`,
      )
      expect(stops).toEqual([
        'SUMMARY:Expand postCollapse post',
        'BUTTON:Vote',
        'A:84 comments',
        'BUTTON:Save',
        'BUTTON:Share',
        'BUTTON:More',
        'IMG:',
        'IMG:A black puppy',
      ])
    })

    it('starts open when asked, and then offers to collapse', () => {
      const { container } = render(
        <CompactPostCard {...base} expanded image={image} kind="image" />,
      )
      expect(container.querySelector('details')!.open).toBe(true)
      expect(container.querySelector('summary')!.textContent).toContain('Collapse post')
    })

    it('hands the opened video its picture as a CSS variable, so it is not requested while closed', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          kind="video"
          poster="https://i.redd.it/poster.jpg"
          video={{
            height: 9,
            player: (
              <video>
                <track kind="captions" />
              </video>
            ),
            width: 16,
          }}
        />,
      )
      const panel = container.querySelector<HTMLElement>('#post-media-abc')!
      expect(panel.style.getPropertyValue('--poster')).toBe('url("https://i.redd.it/poster.jpg")')
    })

    it('holds the video player slot of a video post', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          kind="video"
          video={{ height: 9, player: <p>Player</p>, width: 16 }}
        />,
      )
      expect(container.querySelector('#post-media-abc')!.textContent).toContain('Player')
    })

    it('is a dimmed icon that screen readers skip for link and text posts', () => {
      for (const kind of [
        <CompactPostCard {...base} key="t" kind="text" preview="Roots." />,
        <CompactPostCard {...base} key="l" kind="link" url="https://example.com/a" />,
      ]) {
        const { container } = render(kind)
        expect(container.querySelector('details')).toBeNull()
        expect(container.querySelector('button[aria-label="Expand post"]')).toBeNull()
        const mark = container.querySelector('[data-expand]')!
        expect(mark.tagName).toBe('SPAN')
        expect(mark.getAttribute('aria-hidden')).toBe('true')
        expect(mark.hasAttribute('data-disabled')).toBe(true)
        cleanup()
      }
    })

    it('has nothing to open on a removed post', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          image={image}
          kind="image"
          removal="removed"
          thumb={{ src: '/small.jpg' }}
        />,
      )
      expect(container.querySelector('details')).toBeNull()
      expect(container.querySelector('img[alt="A black puppy"]')).toBeNull()
      expect(container.querySelector('[data-thumbnail] img')).toBeNull()
    })

    it('keeps the picture behind its cover until the reader asks for it', () => {
      const { container } = render(
        <CompactPostCard
          {...base}
          gate
          image={{ ...image, blurred: '/blurred.jpg' }}
          kind="image"
          nsfw
          thumb={{ blurred: '/blurred-thumb.jpg', src: '/sharp-thumb.jpg' }}
        />,
      )
      const cover = container.querySelector<HTMLDetailsElement>('#post-media-abc details')!
      expect(cover.open).toBe(false)
      expect(cover.querySelector('summary')!.textContent).toContain('View NSFW content')
      expect(cover.querySelector('img[alt="A black puppy"]')).toBeTruthy()
      expect(container.querySelector('[data-thumbnail]')!.innerHTML).not.toContain('sharp-thumb')
    })
  })
})
