// @vitest-environment happy-dom
import { isValidElement, type ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'
import type { FlairView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'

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
const BLURRED = '/blurred.jpg'

/** The card rendered to static HTML on the server, as a detached element to query. */
async function html(node: ReactNode) {
  const host = document.createElement('div')
  host.innerHTML = await renderServer(node)
  return host
}

describe('post card', () => {
  it('is an article named by its title, and the title is a link to the post', () => {
    render(<PostCard {...base} kind="text" />)
    const article = screen.getByRole('article', { name: 'Repotting a rootbound fern' })
    const heading = within(article).getByRole('heading', { level: 2 })
    const link = within(heading).getByRole('link', { name: 'Repotting a rootbound fern' })
    expect(link.getAttribute('href')).toBe(base.href)
  })

  it('shows the community, then the time as a machine-readable date', () => {
    const { container } = render(<PostCard {...base} kind="text" />)
    expect(screen.getByRole('link', { name: 'r/PlantClinic' }).getAttribute('href')).toBe(
      '/r/PlantClinic',
    )
    const time = container.querySelector('time')!
    expect(time.textContent).toBe('3 hr. ago')
    expect(time.getAttribute('datetime')).toBe(base.dateTime)
  })

  it('shows a text preview for a text post, and none without a body', () => {
    const { container, rerender } = render(
      <PostCard {...base} kind="text" preview="Roots circling the pot twice." />,
    )
    expect(screen.getByText('Roots circling the pot twice.')).toBeTruthy()
    rerender(<PostCard {...base} kind="text" />)
    expect(container.querySelector('p')).toBeNull()
  })

  it('draws an image post with a described picture and a decorative blurred copy', () => {
    const { container } = render(
      <PostCard
        {...base}
        image={{
          alt: 'A fern in a clay pot',
          height: 800,
          src: 'data:image/gif;base64,R0lGOA==',
          width: 1000,
        }}
        kind="image"
      />,
    )
    expect(screen.getByRole('img', { name: 'A fern in a clay pot' })).toBeTruthy()
    const images = container.querySelectorAll('img')
    expect(images).toHaveLength(2)
    expect(images[0]?.getAttribute('aria-hidden')).toBe('true')
    expect(images[0]?.getAttribute('alt')).toBe('')
    const box = images[1]?.closest('div') as HTMLElement
    expect(box.style.aspectRatio).toBe('1000 / 800')
  })

  it('draws a video post with its player in the slot, on black, with no blurred copy', () => {
    const { container } = render(
      <PostCard
        {...base}
        kind="video"
        video={{ height: 16, player: <div data-testid="player" />, width: 9 }}
      />,
    )
    const player = screen.getByTestId('player')
    expect(container.querySelector('img')).toBeNull()
    const box = player.parentElement?.parentElement as HTMLElement
    expect(box.style.aspectRatio).toBe('9 / 16')
    expect(box.className).toContain('videoBox')
  })

  it('names the title from the post, so two requests never share an id', async () => {
    const first = await html(<PostCard {...base} kind="text" postId="aaa111" />)
    const second = await html(<PostCard {...base} kind="text" postId="bbb222" />)
    const ids = [first, second].map((host) => host.querySelector('h2')!.id)
    expect(ids).toEqual(['post-title-aaa111', 'post-title-bbb222'])
    for (const host of [first, second]) {
      const id = host.querySelector('h2')!.id
      expect(host.querySelector('article')!.getAttribute('aria-labelledby')).toBe(id)
    }
  })

  it('puts no function on any element the card returns, so it needs no client handlers', () => {
    const functionProps: string[] = []
    function walk(node: ReactNode) {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!isValidElement(node)) return
      const props = node.props as Record<string, unknown>
      for (const [name, value] of Object.entries(props)) {
        if (typeof value === 'function') functionProps.push(name)
      }
      walk(props.children as ReactNode)
    }
    walk(PostCard({ ...base, kind: 'text', preview: 'A few lines' }))
    walk(PostCard({ ...base, image, kind: 'image' }))
    walk(PostCard({ ...base, kind: 'link', thumbnail: '/thumb.jpg', url: 'https://example.com/a' }))
    walk(
      PostCard({
        ...base,
        gate: true,
        image: { ...image, blurred: BLURRED },
        kind: 'image',
        nsfw: true,
      }),
    )
    expect(functionProps).toEqual([])
  })

  it('keeps a gated picture in the details, away from the summary, and covers with the blurred copy', async () => {
    const host = await html(
      <PostCard {...base} gate image={{ ...image, blurred: BLURRED }} kind="image" nsfw />,
    )
    const details = host.querySelector('details') as HTMLDetailsElement
    const summary = details.querySelector('summary') as HTMLElement
    expect(details.open).toBe(false)
    expect(summary.textContent).toContain('View NSFW content')
    expect(summary.textContent).toContain('Hide NSFW content')
    // The cover is the blurred file with no description, and nothing sharp is in the summary.
    const cover = summary.querySelector('img') as HTMLImageElement
    expect(cover.getAttribute('alt')).toBe('')
    expect(cover.getAttribute('src')).toContain('blurred.jpg')
    expect(summary.innerHTML).not.toContain('sharp.jpg')
    expect(summary.innerHTML).not.toContain('A black puppy')
    // The described picture is in the details, after the summary, and loads lazily.
    const described = [...details.querySelectorAll('img[alt="A black puppy"]')]
    expect(described).toHaveLength(1)
    expect(summary.contains(described[0]!)).toBe(false)
    expect(described[0]!.getAttribute('loading')).toBe('lazy')
    expect(host.querySelectorAll('img[alt="A black puppy"]')).toHaveLength(1)
  })

  it('covers a gated picture with a plain dark box when it has no blurred copy', async () => {
    const host = await html(<PostCard {...base} gate image={image} kind="image" nsfw />)
    const summary = host.querySelector('summary') as HTMLElement
    expect(summary.querySelector('img')).toBeNull()
    expect(summary.innerHTML).not.toContain('sharp.jpg')
    expect(summary.textContent).toContain('View NSFW content')
  })

  it('leaves out the details when the post is not gated', async () => {
    const host = await html(<PostCard {...base} image={image} kind="image" nsfw />)
    expect(host.querySelector('details')).toBeNull()
    expect(host.querySelector('img[alt="A black puppy"]')).not.toBeNull()
  })

  it('gates a video: its blurred poster in the summary, its player only in the details', async () => {
    const host = await html(
      <PostCard
        {...base}
        gate
        kind="video"
        nsfw
        video={{ blurred: BLURRED, height: 9, player: <div data-testid="player" />, width: 16 }}
      />,
    )
    const details = host.querySelector('details') as HTMLDetailsElement
    const summary = details.querySelector('summary') as HTMLElement
    const player = host.querySelector('[data-testid="player"]') as HTMLElement
    expect(details.open).toBe(false)
    expect(details.contains(player)).toBe(true)
    expect(summary.contains(player)).toBe(false)
    expect(summary.querySelector('video, iframe')).toBeNull()
    expect(summary.querySelector('img')?.getAttribute('src')).toContain('blurred.jpg')
    expect(summary.textContent).toContain('View NSFW content')
  })

  it('blurs a gated link thumbnail with the blurred copy and a scrim, and no button', async () => {
    const host = await html(
      <PostCard
        {...base}
        gate
        kind="link"
        thumbnail="/thumb-sharp.jpg"
        thumbnailBlurred="/thumb-blurred.jpg"
        url="https://example.com/a"
      />,
    )
    const thumbnail = host.querySelector('a[tabindex="-1"]') as HTMLElement
    const cover = thumbnail.querySelector('img') as HTMLImageElement
    expect(cover.getAttribute('src')).toContain('thumb-blurred.jpg')
    expect(cover.getAttribute('alt')).toBe('')
    expect(host.innerHTML).not.toContain('thumb-sharp.jpg')
    expect(thumbnail.querySelector('[class*="scrim"]')).not.toBeNull()
    expect(thumbnail.querySelector('[class*="coverFrame"]')).not.toBeNull()
    expect(host.querySelector('details')).toBeNull()
    expect(host.textContent).not.toContain('View NSFW content')
  })

  it('covers a gated link thumbnail with a plain dark box when it has no blurred copy', async () => {
    const host = await html(
      <PostCard
        {...base}
        gate
        kind="link"
        thumbnail="/thumb-sharp.jpg"
        url="https://example.com/a"
      />,
    )
    const thumbnail = host.querySelector('a[tabindex="-1"]') as HTMLElement
    expect(thumbnail.querySelector('img')).toBeNull()
    expect(host.innerHTML).not.toContain('thumb-sharp.jpg')
    expect(thumbnail.querySelector('[class*="scrim"]')).not.toBeNull()
  })

  it('covers a gated spoiler picture like the NSFW cover, as "View spoiler"', async () => {
    const host = await html(
      <PostCard {...base} gate image={{ ...image, blurred: BLURRED }} kind="image" spoiler />,
    )
    const details = host.querySelector('details') as HTMLDetailsElement
    const summary = details.querySelector('summary') as HTMLElement
    expect(details.open).toBe(false)
    expect(summary.textContent).toContain('View spoiler')
    expect(summary.textContent).toContain('Hide spoiler')
    expect(summary.textContent).not.toContain('NSFW')
    expect(summary.querySelector('img')?.getAttribute('src')).toContain('blurred.jpg')
    expect(summary.innerHTML).not.toContain('sharp.jpg')
  })

  it('covers a gated spoiler picture with a plain dark box when it has no blurred copy', async () => {
    const host = await html(<PostCard {...base} gate image={image} kind="image" spoiler />)
    const summary = host.querySelector('summary') as HTMLElement
    expect(summary.querySelector('img')).toBeNull()
    expect(summary.innerHTML).not.toContain('sharp.jpg')
    expect(summary.textContent).toContain('View spoiler')
  })

  it('gates a spoiler video with its player only in the details', async () => {
    const host = await html(
      <PostCard
        {...base}
        gate
        kind="video"
        spoiler
        video={{ blurred: BLURRED, height: 9, player: <div data-testid="player" />, width: 16 }}
      />,
    )
    const details = host.querySelector('details') as HTMLDetailsElement
    const player = host.querySelector('[data-testid="player"]') as HTMLElement
    expect(details.contains(player)).toBe(true)
    expect(details.querySelector('summary')?.contains(player)).toBe(false)
    expect(details.querySelector('summary')?.textContent).toContain('View spoiler')
  })

  it('uses one cover and one button for a post that is NSFW and a spoiler', async () => {
    const host = await html(
      <PostCard {...base} gate image={{ ...image, blurred: BLURRED }} kind="image" nsfw spoiler />,
    )
    expect(host.querySelectorAll('details')).toHaveLength(1)
    expect(host.querySelectorAll('summary')).toHaveLength(1)
    const summary = host.querySelector('summary') as HTMLElement
    expect(summary.textContent).toContain('View NSFW content & spoilers')
    expect(summary.textContent).toContain('Hide NSFW content & spoilers')
  })

  it('keeps the NSFW label for an NSFW post that is not a spoiler', async () => {
    const host = await html(<PostCard {...base} gate image={image} kind="image" nsfw />)
    const text = host.querySelector('summary')?.textContent
    expect(text).toContain('View NSFW content')
    expect(text).not.toContain('spoiler')
  })

  it('puts a gated spoiler text preview inside the closed details, never in the cover', async () => {
    const host = await html(
      <PostCard {...base} gate kind="text" preview="The butler did it, in the library." spoiler />,
    )
    const details = host.querySelector('details') as HTMLDetailsElement
    const summary = details.querySelector('summary') as HTMLElement
    expect(details.open).toBe(false)
    expect(summary.textContent).toContain('View spoiler')
    expect(summary.textContent).toContain('Hide spoiler')
    expect(summary.textContent).not.toContain('butler')
    expect(summary.querySelector('img')).toBeNull()
    const text = [...details.querySelectorAll('p')].find((p) => p.textContent?.includes('butler'))
    expect(text).toBeTruthy()
    expect(summary.contains(text!)).toBe(false)
    // The words occur once: there is no blurred copy of them.
    expect(host.innerHTML.match(/butler/g)).toHaveLength(1)
  })

  it('renders no cover for a gated spoiler text post without a preview', async () => {
    const host = await html(<PostCard {...base} gate kind="text" spoiler />)
    expect(host.querySelector('details')).toBeNull()
  })

  it('leaves an NSFW-only text post and an ungated spoiler text post as plain text', async () => {
    const nsfwOnly = await html(<PostCard {...base} gate kind="text" nsfw preview="Plain words" />)
    expect(nsfwOnly.querySelector('details')).toBeNull()
    expect(nsfwOnly.textContent).toContain('Plain words')
    const ungated = await html(<PostCard {...base} kind="text" preview="Plain words" spoiler />)
    expect(ungated.querySelector('details')).toBeNull()
    expect(ungated.textContent).toContain('Plain words')
  })

  it('covers a gated spoiler link thumbnail with no button', async () => {
    const host = await html(
      <PostCard
        {...base}
        gate
        kind="link"
        spoiler
        thumbnail="/thumb-sharp.jpg"
        thumbnailBlurred="/thumb-blurred.jpg"
        url="https://example.com/a"
      />,
    )
    expect(host.querySelector('details')).toBeNull()
    expect(host.innerHTML).not.toContain('thumb-sharp.jpg')
    expect(host.textContent).not.toContain('View spoiler')
  })

  it('shows a link post with its address as an outside link and a thumbnail', () => {
    const { container } = render(
      <PostCard
        {...base}
        kind="link"
        thumbnail="data:image/gif;base64,R0lGOA=="
        url="https://example.com/ferns/repotting"
      />,
    )
    const address = screen.getByRole('link', { name: 'https://example.com/ferns/repotting' })
    expect(address.getAttribute('href')).toBe('https://example.com/ferns/repotting')
    expect(address.getAttribute('target')).toBe('_blank')
    expect(address.getAttribute('rel')).toBe('noopener noreferrer')
    expect(container.querySelector('img')).not.toBeNull()
  })

  it('leaves out the thumbnail when a link post has none', () => {
    const { container } = render(<PostCard {...base} kind="link" url="https://example.com/ferns" />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getAllByRole('link', { name: /example\.com/ })).toHaveLength(1)
  })

  it('marks NSFW posts only when asked', () => {
    const { rerender } = render(<PostCard {...base} kind="text" />)
    expect(screen.queryByText('NSFW')).toBeNull()
    rerender(<PostCard {...base} kind="text" nsfw />)
    expect(screen.getByText('NSFW')).toBeTruthy()
  })

  it('renders the join slot only when one is passed', () => {
    const { rerender } = render(<PostCard {...base} kind="text" />)
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
    rerender(<PostCard {...base} join={<button type="button">Join</button>} kind="text" />)
    expect(screen.getByRole('button', { name: 'Join' })).toBeTruthy()
  })

  it('draws Join once, with a dot before it that screen readers skip, for the phone layout', () => {
    render(<PostCard {...base} join={<button type="button">Join</button>} kind="text" />)
    const join = screen.getByRole('button', { name: 'Join' })
    expect(screen.getAllByText('Join')).toHaveLength(1)
    const dot = join.previousElementSibling!
    expect(dot.textContent).toBe('•')
    expect(dot.getAttribute('aria-hidden')).toBe('true')
  })

  it('marks the action row when the comment count is long, so a narrow card can make room', () => {
    const { rerender } = render(<PostCard {...base} kind="text" />)
    const footer = () => screen.getByRole('article').querySelector('footer')!
    expect(footer().hasAttribute('data-long')).toBe(false)
    rerender(<PostCard {...base} commentCount="12.3k" kind="text" />)
    expect(footer().hasAttribute('data-long')).toBe(true)
  })

  it('puts the vote, comments, save and share controls in the action row in that order', () => {
    render(<PostCard {...base} kind="text" />)
    const footer = screen.getByRole('article').querySelector('footer')!
    const names = [...footer.querySelectorAll('button, a')].map((el) => el.textContent)
    expect(names).toEqual(['Vote', '84', 'Save', 'Share'])
    expect(within(footer).getByRole('link', { name: '84 comments' }).getAttribute('href')).toBe(
      base.href,
    )
  })

  it('jumps to the comments from the post page, and links to the post from a feed', () => {
    const { rerender } = render(<PostCard {...base} kind="text" layout="post" />)
    const link = () => screen.getByRole('link', { name: '84 comments' })
    expect(link().getAttribute('href')).toBe('#comments')
    rerender(<PostCard {...base} kind="text" />)
    expect(link().getAttribute('href')).toBe(base.href)
  })

  it('puts the more slot in the header, away from the action row', () => {
    render(<PostCard {...base} kind="text" />)
    const header = screen.getByRole('article').querySelector('header')!
    expect(within(header).getByRole('button', { name: 'More' })).toBeTruthy()
  })
  describe('flair', () => {
    it('takes the real FlairView from the reader', () => {
      const real: FlairView = {
        backgroundColor: '#FFF07D',
        parts: [
          { kind: 'emoji', name: 'fern', src: '/fern.png' },
          { kind: 'text', text: ' Question' },
        ],
        text: ':fern: Question',
        textColor: 'dark',
      }
      const { container } = render(<PostCard {...base} flair={real} kind="text" />)
      expect(container.querySelector('p[class*="flair"]')?.textContent).toBe(' Question')
    })

    const text = {
      backgroundColor: '#0079d3',
      parts: [{ kind: 'text' as const, text: 'Plant ID' }],
      textColor: 'light' as const,
    }
    const flair = (container: HTMLElement) => container.querySelector('[class*="flair"]')

    it('renders nothing without flair', () => {
      const { container, rerender } = render(<PostCard {...base} kind="text" />)
      expect(flair(container)).toBeNull()
      rerender(<PostCard {...base} flair={null} kind="text" />)
      expect(flair(container)).toBeNull()
    })

    it('shows the full flair text', () => {
      const { container } = render(<PostCard {...base} flair={text} kind="text" />)
      expect(flair(container)?.textContent).toBe('Plant ID')
    })

    it('shows an emoji as a 16px picture named by its code', () => {
      const { container } = render(
        <PostCard
          {...base}
          flair={{
            ...text,
            parts: [
              { kind: 'emoji', name: 'fern', src: '/fern.png' },
              { kind: 'text', text: ' Fern' },
            ],
          }}
          kind="text"
        />,
      )
      const img = flair(container)!.querySelector('img')!
      expect(img.getAttribute('alt')).toBe(':fern:')
      expect(img.getAttribute('width')).toBe('16')
      expect(img.getAttribute('height')).toBe('16')
      expect(flair(container)!.textContent).toBe(' Fern')
    })

    it('takes its own background color as an inline style, and none without one', () => {
      const { container, rerender } = render(<PostCard {...base} flair={text} kind="text" />)
      expect((flair(container) as HTMLElement).style.backgroundColor).not.toBe('')
      rerender(<PostCard {...base} flair={{ ...text, backgroundColor: null }} kind="text" />)
      expect((flair(container) as HTMLElement).style.backgroundColor).toBe('')
    })

    it('sets light and dark text apart on a colored flair', () => {
      const { container, rerender } = render(<PostCard {...base} flair={text} kind="text" />)
      const light = flair(container)!.className
      rerender(<PostCard {...base} flair={{ ...text, textColor: 'dark' }} kind="text" />)
      const dark = flair(container)!.className
      expect(light).not.toBe(dark)
      expect(light).toContain('flairLight')
      expect(dark).toContain('flairDark')
    })

    it('ignores the text color when there is no background color', () => {
      const { container, rerender } = render(
        <PostCard {...base} flair={{ ...text, backgroundColor: null }} kind="text" />,
      )
      const light = flair(container)!.className
      rerender(
        <PostCard
          {...base}
          flair={{ ...text, backgroundColor: null, textColor: 'dark' }}
          kind="text"
        />,
      )
      expect(flair(container)!.className).toBe(light)
    })

    it('sits right after the title, before the preview', () => {
      const { container } = render(
        <PostCard {...base} flair={text} kind="text" preview="Roots circling." />,
      )
      const h2 = container.querySelector('h2')!
      expect(h2.nextElementSibling).toBe(flair(container))
      expect(flair(container)!.nextElementSibling?.textContent).toBe('Roots circling.')
    })

    it('sits right after the title, before the media', () => {
      const { container } = render(<PostCard {...base} flair={text} image={image} kind="image" />)
      expect(container.querySelector('h2')!.nextElementSibling).toBe(flair(container))
      expect(flair(container)!.nextElementSibling?.className).toContain('media')
    })

    it('sits between the title and the address on a link post', () => {
      const { container } = render(
        <PostCard {...base} flair={text} kind="link" url="https://example.com/fern" />,
      )
      const h2 = container.querySelector('h2')!
      expect(h2.nextElementSibling).toBe(flair(container))
      expect(flair(container)!.nextElementSibling?.className).toContain('url')
    })
  })
})
