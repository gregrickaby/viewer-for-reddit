// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'
afterEach(cleanup)

const base = {
  commentCount: '84',
  commentLabel: '84 comments',
  community: { href: '/r/PugLife', name: 'PugLife' },
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/PugLife/comments/abc/our_pug_learned_to_open_the_back_door',
  more: <button type="button">More</button>,
  postId: 'abc',
  save: <button type="button">Save</button>,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  title: 'Our pug learned to open the back door',
  vote: <button type="button">Vote</button>,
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

const KINDS = {
  text: { kind: 'text', preview: 'Preview words for the pug.' },
  image: {
    kind: 'image',
    image: { src: '/pug.jpg', alt: 'A pug', width: 400, height: 300, blurred: '/pug-b.jpg' },
  },
  video: {
    kind: 'video',
    video: { width: 400, height: 300, player: <div data-testid="player" /> },
  },
  link: { kind: 'link', url: 'https://example.com/pug', thumbnail: '/thumb.jpg' },
} as const

describe('post card crosspost', () => {
  for (const [name, content] of Object.entries(KINDS)) {
    it(`shows the original's community, time, title and counts around a ${name} post`, () => {
      const { container } = render(<PostCard {...base} {...content} crosspost={crosspost} />)
      const box = container.querySelector('[aria-label="Original post"]')!
      expect(box).toBeTruthy()
      const community = within(box as HTMLElement).getByRole('link', { name: 'r/DogTraining' })
      expect(community.getAttribute('href')).toBe('/r/DogTraining')
      expect(community.querySelector('img, svg')).toBeNull()
      const time = box.querySelector('time')!
      expect(time.textContent).toBe('5 hr. ago')
      expect(time.getAttribute('datetime')).toBe(crosspost.dateTime)
      expect(box.textContent).toContain('101 upvotes')
      expect(box.textContent).toContain('3 comments')
      const title = within(box as HTMLElement).getByRole('heading', { name: crosspost.title })
      expect(title.querySelector('a')!.getAttribute('href')).toBe(crosspost.href)
    })
  }

  it('puts the content inside the box and the action row outside it', () => {
    const { container } = render(<PostCard {...base} {...KINDS.image} crosspost={crosspost} />)
    const box = container.querySelector('[aria-label="Original post"]')!
    expect(box.querySelector('img[alt="A pug"]')).toBeTruthy()
    expect(box.querySelector('footer')).toBeNull()
    expect(within(box as HTMLElement).queryByRole('button')).toBeNull()
    const actions = container.querySelector('footer')!
    expect(box.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps the video player and the text preview inside the box', () => {
    const video = render(<PostCard {...base} {...KINDS.video} crosspost={crosspost} />)
    expect(
      video.container.querySelector('[aria-label="Original post"] [data-testid="player"]'),
    ).toBeTruthy()
    video.unmount()
    render(<PostCard {...base} {...KINDS.text} crosspost={crosspost} />)
    expect(
      screen.getByText('Preview words for the pug.').closest('[aria-label="Original post"]'),
    ).toBeTruthy()
  })

  it('draws a link post as the original title, then the address and thumbnail, in the box', () => {
    const { container } = render(
      <PostCard {...base} {...KINDS.link} crosspost={{ ...crosspost, title: 'Another title' }} />,
    )
    const box = container.querySelector('[aria-label="Original post"]')!
    expect(within(box as HTMLElement).getAllByRole('heading')).toHaveLength(1)
    expect(within(box as HTMLElement).getByRole('link', { name: /example\.com\/pug/ })).toBeTruthy()
    expect(box.querySelector('a[tabindex="-1"]')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: base.title })).toBeTruthy()
    expect(
      container.querySelectorAll(
        '[aria-label="Original post"] h2, [aria-label="Original post"] h3',
      ),
    ).toHaveLength(1)
  })

  describe('when the titles match', () => {
    it('draws the original title once, as the only heading', () => {
      render(<PostCard {...base} {...KINDS.image} crosspost={crosspost} />)
      const headings = screen.getAllByRole('heading')
      expect(headings).toHaveLength(1)
      expect(headings[0]!.tagName).toBe('H2')
      expect(headings[0]!.textContent).toBe(crosspost.title)
      expect(headings[0]!.closest('[aria-label="Original post"]')).toBeTruthy()
    })

    it('ignores spaces around the titles', () => {
      render(
        <PostCard
          {...base}
          {...KINDS.text}
          crosspost={{ ...crosspost, title: `  ${base.title} ` }}
          title={` ${base.title}  `}
        />,
      )
      expect(screen.getAllByRole('heading')).toHaveLength(1)
    })

    it('keeps a link to the shared post, named by the title, that names the card', () => {
      const { container } = render(<PostCard {...base} {...KINDS.image} crosspost={crosspost} />)
      const stretched = container.querySelector(`a[href="${base.href}"]`)!
      expect(stretched.id).toBe('post-title-abc')
      expect(stretched.textContent).toBe(base.title)
      expect(stretched.closest('[aria-label="Original post"]')).toBeNull()
      expect(stretched.closest('h1, h2, h3')).toBeNull()
      expect(stretched.querySelector('.visually-hidden')).toBeTruthy()
      expect(screen.getByRole('article', { name: base.title })).toBeTruthy()
    })

    it('still draws the flair, with the shared post as the only link above the box', () => {
      render(
        <PostCard
          {...base}
          {...KINDS.text}
          crosspost={crosspost}
          flair={{
            backgroundColor: null,
            parts: [{ kind: 'text', text: 'Question' }],
            textColor: 'light',
          }}
        />,
      )
      expect(screen.getByText('Question').closest('[aria-label="Original post"]')).toBeNull()
    })
  })

  describe('when the titles differ', () => {
    it('keeps the shared title as its heading above the box and the original one level lower', () => {
      const { container } = render(
        <PostCard
          {...base}
          {...KINDS.text}
          crosspost={{ ...crosspost, title: 'The first post' }}
        />,
      )
      const own = screen.getByRole('heading', { level: 2, name: base.title })
      expect(own.querySelector('a')!.getAttribute('href')).toBe(base.href)
      expect(own.id).toBe('post-title-abc')
      const original = screen.getByRole('heading', { level: 3, name: 'The first post' })
      const box = container.querySelector('[aria-label="Original post"]')!
      expect(box.contains(original)).toBe(true)
      expect(box.contains(own)).toBe(false)
      expect(own.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(screen.getByRole('article', { name: base.title })).toBeTruthy()
    })
  })

  describe('with a removal', () => {
    for (const [name, content] of Object.entries(KINDS)) {
      it(`replaces the whole box of a ${name} post with the notice, leaving nothing of the original`, () => {
        const { container } = render(
          <PostCard {...base} {...content} crosspost={crosspost} removal="removed" />,
        )
        expect(screen.getByText('Post removed')).toBeTruthy()
        expect(container.querySelector('[aria-label="Original post"]')).toBeNull()
        for (const gone of ['DogTraining', '5 hr. ago', '101 upvotes', '3 comments', 'xyz']) {
          expect(container.innerHTML).not.toContain(gone)
        }
        const heading = screen.getByRole('heading', { name: base.title })
        expect(heading.tagName).toBe('H2')
        expect(heading.id).toBe('post-title-abc')
      })
    }
  })

  describe('without a crosspost', () => {
    const flair = (backgroundColor: string | null, textColor: 'light' | 'dark') => ({
      backgroundColor,
      parts: [{ kind: 'text' as const, text: 'Question' }],
      textColor,
    })
    const extras = [{}, { crosspost: null }, { crosspost: undefined }]

    for (const extra of extras) {
      const label = 'crosspost' in extra ? String(extra.crosspost) : 'no value'

      it(`keeps the flair's class exact with ${label}`, () => {
        const plain = render(
          <PostCard {...base} {...extra} flair={flair(null, 'light')} kind="text" />,
        )
        expect(plain.container.querySelector('p[class*="flair"]')!.getAttribute('class')).toBe(
          'flair ',
        )
        plain.unmount()
        const colored = render(
          <PostCard {...base} {...extra} flair={flair('#FFF07D', 'dark')} kind="text" />,
        )
        expect(colored.container.querySelector('p[class*="flair"]')!.getAttribute('class')).toBe(
          'flair flairDark',
        )
      })

      it(`keeps a link post's title, flair, address and thumbnail in one row with ${label}`, () => {
        const { container } = render(
          <PostCard
            {...base}
            {...extra}
            flair={flair(null, 'light')}
            kind="link"
            thumbnail="/thumb.jpg"
            url="https://example.com/pug"
          />,
        )
        const row = container.querySelector('.linkRow')!
        expect(row.className).toBe('linkRow hasThumbnail')
        expect([...row.children].map((child) => child.className)).toEqual(['linkText', 'thumbnail'])
        const text = row.querySelector('.linkText')!
        expect([...text.children].map((child) => child.tagName)).toEqual(['H2', 'P', 'P'])
        expect(text.children[1]!.className).toBe('flair ')
        expect(text.children[2]!.className).toBe('url')
      })

      it(`keeps the title as the h2 with its link and no original box with ${label}`, () => {
        for (const content of Object.values(KINDS)) {
          const { container, unmount } = render(<PostCard {...base} {...extra} {...content} />)
          const heading = screen.getByRole('heading', { name: base.title })
          expect(heading.tagName).toBe('H2')
          expect(heading.id).toBe('post-title-abc')
          expect(heading.querySelector('a')!.getAttribute('href')).toBe(base.href)
          expect(screen.getAllByRole('heading')).toHaveLength(1)
          expect(container.querySelector('[aria-label="Original post"]')).toBeNull()
          expect(container.querySelector('.visually-hidden')).toBeNull()
          unmount()
        }
      })
    }
  })
})
