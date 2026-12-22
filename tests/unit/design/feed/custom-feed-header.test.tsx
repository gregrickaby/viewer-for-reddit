// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  CommunitiesHeader,
  CustomFeedHeader,
  CustomFeedHeaderSkeleton,
} from '@/components/design/feed/custom-feed-header'

afterEach(cleanup)

const owner = { href: '/user/fern', name: 'fern' }

function show(props: Partial<Parameters<typeof CustomFeedHeader>[0]> = {}) {
  return render(
    <CustomFeedHeader communityCount={null} icon={null} name="Plants" owner={null} {...props} />,
  )
}

describe('a custom feed header', () => {
  it('names the feed, links its owner and counts its communities', () => {
    const { container } = show({ communityCount: 1200, owner })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Plants')
    expect(screen.getByRole('link', { name: 'u/fern' }).getAttribute('href')).toBe('/user/fern')
    expect(container.querySelector('p')!.textContent).toBe('Created by u/fern, 1.2K communities')
  })

  it.each([
    [0, '0 communities'],
    [1, '1 community'],
    [2, '2 communities'],
  ])('says %i as "%s" with no owner', (communityCount, text) => {
    const { container } = show({ communityCount })
    expect(container.querySelector('p')!.textContent).toBe(text)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('has only the owner line when the count is unknown', () => {
    const { container } = show({ owner })
    expect(container.querySelector('p')!.textContent).toBe('Created by u/fern')
  })

  it('has no details line or buttons when there is nothing to put in them', () => {
    const { container } = show()
    expect(container.querySelector('p')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the picture it is given, and an icon when there is none', () => {
    const { container, rerender } = show({ icon: 'https://i.redd.it/fern.png' })
    expect(container.querySelector('img')!.getAttribute('src')).toBe('https://i.redd.it/fern.png')
    rerender(<CustomFeedHeader communityCount={null} icon={null} name="Plants" owner={null} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).toBeTruthy()
  })

  it('puts the actions it is given in the header', () => {
    show({ actions: <button type="button">Edit</button> })
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })
})

describe('a merged communities header', () => {
  it('is one heading of links joined with " + ", with a given label over r/name', () => {
    render(
      <CommunitiesHeader
        communities={[
          { href: '/r/pics', name: 'pics' },
          { href: '/user/fern', label: 'u/fern', name: 'u_fern' },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('r/pics + u/fern')
    expect(screen.getByRole('link', { name: 'r/pics' }).getAttribute('href')).toBe('/r/pics')
    expect(screen.getByRole('link', { name: 'u/fern' }).getAttribute('href')).toBe('/user/fern')
  })
})

describe('the header placeholder', () => {
  it('is busy and says what is loading', () => {
    const { container } = render(<CustomFeedHeaderSkeleton />)
    expect(screen.getByText('Loading custom feed…')).toBeTruthy()
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
    expect(screen.queryByRole('heading')).toBeNull()
  })
})
