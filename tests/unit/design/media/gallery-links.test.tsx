// @vitest-environment happy-dom
import type { ComponentProps } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Gallery, type GalleryItem } from '@/components/design/media/gallery'

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: ComponentProps<'a'>) => (
    <a data-next-link="" href={href} {...rest}>
      {children}
    </a>
  ),
}))

afterEach(cleanup)

function item(href: string): GalleryItem {
  return {
    href,
    image: { alt: 'A pug', height: 3, src: '/pug.jpg', width: 4 },
    key: 'pug',
  }
}

describe('gallery picture links', () => {
  it('draws a link to a page in the app with next/link, so the post opens over the page', () => {
    render(<Gallery items={[item('/r/PugLife/comments/abc/title')]} label="Pug" />)
    expect(screen.getByRole('link', { name: 'A pug' }).hasAttribute('data-next-link')).toBe(true)
  })

  it.each(['https://i.redd.it/pug.jpg', '//i.redd.it/pug.jpg'])(
    'keeps a plain link to %s, which is another host',
    (href) => {
      render(<Gallery items={[item(href)]} label="Pug" />)
      expect(screen.getByRole('link', { name: 'A pug' }).hasAttribute('data-next-link')).toBe(false)
    },
  )

  it('still hands a click to onOpen with the slide index', () => {
    const onOpen = vi.fn((_index: number, event: { preventDefault: () => void }) =>
      event.preventDefault(),
    )
    render(<Gallery items={[item('/r/PugLife/comments/abc/title')]} label="Pug" onOpen={onOpen} />)
    fireEvent.click(screen.getByRole('link', { name: 'A pug' }))
    expect(onOpen).toHaveBeenCalledWith(0, expect.anything())
  })
})
