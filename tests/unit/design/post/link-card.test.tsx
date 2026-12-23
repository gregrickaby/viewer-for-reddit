// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LinkCard } from '@/components/design/post/link-card'

const card = (changes: Partial<Parameters<typeof LinkCard>[0]> = {}) => (
  <LinkCard
    community="pics"
    communityIcon="data:image/png;base64,aWNvbg=="
    isVideo={false}
    logo="data:image/png;base64,bG9nbw=="
    numComments={1}
    picture="data:image/png;base64,cGlj"
    score={1234}
    title="A title"
    {...changes}
  />
)

const sources = (container: HTMLElement) =>
  [...container.querySelectorAll('img')].map((image) => image.getAttribute('src'))

afterEach(cleanup)

describe('LinkCard', () => {
  it('shows the community, votes, comments and pictures, without the title', () => {
    const { container } = render(card())
    expect(screen.getByText('r/pics')).toBeTruthy()
    expect(screen.getByText('1.2K')).toBeTruthy()
    expect(screen.getByText('1 comment')).toBeTruthy()
    expect(sources(container)).toHaveLength(3)
    expect(screen.queryByText('A title')).toBeNull()
    expect(screen.queryByTestId('play')).toBeNull()
  })

  it('shows the title when there is no picture, with no play button', () => {
    render(card({ picture: null, isVideo: true }))
    expect(screen.getByText('A title')).toBeTruthy()
    expect(screen.queryByTestId('play')).toBeNull()
  })

  it('puts a play button on a video', () => {
    render(card({ isVideo: true }))
    expect(screen.getByTestId('play')).toBeTruthy()
  })

  it('shows a bullet for hidden votes', () => {
    render(card({ score: null }))
    expect(screen.getByText('•')).toBeTruthy()
    expect(screen.queryByText('1.2K')).toBeNull()
  })

  it('leaves out a missing community picture', () => {
    const { container } = render(card({ communityIcon: null }))
    expect(sources(container)).toHaveLength(2)
  })

  it.each([
    ['square', '1200px'],
    ['wide', '630px'],
  ] as const)('is 1200 wide and %s', (shape, height) => {
    const { container } = render(card({ shape }))
    const root = container.firstElementChild as HTMLElement
    expect(root.style.width).toBe('1200px')
    expect(root.style.height).toBe(height)
  })
})
