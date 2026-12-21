// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Gallery } from '@/components/media/gallery'
import type { GalleryItem } from '@/lib/view-models'
import { imageSet } from '@/tests/helpers/views'

afterEach(cleanup)

const items: GalleryItem[] = [
  {
    media: { type: 'image', image: imageSet({ src: 'https://i.redd.it/1.jpg' }) },
    caption: 'One',
    outboundUrl: null,
  },
  {
    media: { type: 'image', image: imageSet({ src: 'https://i.redd.it/2.jpg' }) },
    caption: null,
    outboundUrl: null,
  },
  {
    media: {
      type: 'animated',
      loop: { mp4: 'https://i.redd.it/3.mp4', width: 1, height: 1 },
      gif: null,
      poster: null,
    },
    caption: null,
    outboundUrl: null,
  },
]

describe('Gallery pictures', () => {
  it('hands every picture to the full-screen viewer as one group, and keeps its link', () => {
    const { container } = render(<Gallery items={items} postId="abc" title="Trail" />)
    const group = container.querySelector('[data-pictures]')
    expect(group?.getAttribute('aria-label')).toBe('Gallery: Trail')
    const links = [...container.querySelectorAll<HTMLAnchorElement>('a[data-picture]')]
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://i.redd.it/1.jpg',
      'https://i.redd.it/2.jpg',
    ])
    expect(links[0]?.dataset).toMatchObject({ alt: 'One', caption: 'One', src: links[0]?.href })
    expect(links[1]?.dataset.alt).toBe('Trail, image 2 of 3')
    expect(links[1]?.getAttribute('target')).toBe('_blank')
  })

  it('draws no dialog of its own', () => {
    const { container } = render(<Gallery items={items} postId="abc" title="Trail" />)
    expect(container.querySelector('dialog')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })
})
