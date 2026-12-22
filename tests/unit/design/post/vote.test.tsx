// @vitest-environment happy-dom

import type { ReactElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { VoteComment, VotePost, type VoteState } from '@/components/design/post/vote'
import { VoteArrow } from '@/components/design/post/vote-arrow'

afterEach(cleanup)

describe.each([
  ['post', VotePost],
  ['comment', VoteComment],
])('vote on a %s', (place, Vote) => {
  it('names the thing and the score on each arrow, with the count between them', () => {
    render(<Vote count="1.2K" score={1204} vote="none" />)
    expect(screen.getByRole('group', { name: 'Vote' }).textContent).toBe('1.2K')
    expect(screen.getByRole('button', { name: `Upvote ${place}, score 1,204` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Downvote ${place}, score 1,204` })).toBeTruthy()
  })

  it('marks a count of five or more characters, so a narrow action row can make room', () => {
    const { rerender } = render(<Vote count="1.2K" score={1204} vote="none" />)
    expect(screen.getByRole('group', { name: 'Vote' }).hasAttribute('data-long')).toBe(false)
    rerender(<Vote count="123.5k" score={123456} vote="none" />)
    expect(screen.getByRole('group', { name: 'Vote' }).hasAttribute('data-long')).toBe(true)
  })

  it('names only the thing when there is no score', () => {
    render(<Vote count="•" vote="none" />)
    expect(screen.getByRole('button', { name: `Upvote ${place}` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Downvote ${place}` })).toBeTruthy()
  })

  it('says the score is hidden when it is', () => {
    render(<Vote count="•" score="hidden" vote="none" />)
    expect(screen.getByRole('button', { name: `Upvote ${place}, score hidden` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Downvote ${place}, score hidden` })).toBeTruthy()
  })

  it('announces a changed count politely', () => {
    render(<Vote count="1.2K" vote="none" />)
    expect(screen.getByText('1.2K').getAttribute('aria-live')).toBe('polite')
  })

  it('makes the arrows submit buttons that send the vote as `target`', () => {
    render(<Vote count="3" vote="none" />)
    const up = screen.getByRole('button', { name: /^Upvote/ }) as HTMLButtonElement
    const down = screen.getByRole('button', { name: /^Downvote/ }) as HTMLButtonElement
    expect([up.type, up.name, up.value]).toEqual(['submit', 'target', '1'])
    expect([down.type, down.name, down.value]).toEqual(['submit', 'target', '-1'])
  })

  it.each<[VoteState, string, string]>([
    ['none', 'false', 'false'],
    ['up', 'true', 'false'],
    ['down', 'false', 'true'],
  ])('with the vote %s presses only the matching arrow', (vote, up, down) => {
    render(<Vote count="3" vote={vote} />)
    expect(screen.getByRole('button', { name: /^Upvote/ }).getAttribute('aria-pressed')).toBe(up)
    expect(screen.getByRole('button', { name: /^Downvote/ }).getAttribute('aria-pressed')).toBe(
      down,
    )
  })

  it('asks for a vote on click and for none when the active arrow is clicked again', () => {
    const onVote = vi.fn()
    const { rerender } = render(<Vote count="3" onVote={onVote} vote="none" />)
    fireEvent.click(screen.getByRole('button', { name: /^Upvote/ }))
    expect(onVote).toHaveBeenLastCalledWith('up')
    fireEvent.click(screen.getByRole('button', { name: /^Downvote/ }))
    expect(onVote).toHaveBeenLastCalledWith('down')

    rerender(<Vote count="3" onVote={onVote} vote="up" />)
    fireEvent.click(screen.getByRole('button', { name: /^Upvote/ }))
    expect(onVote).toHaveBeenLastCalledWith('none')
  })

  it('disables both arrows', () => {
    const onVote = vi.fn()
    render(<Vote count="3" disabled onVote={onVote} vote="none" />)
    for (const name of [/^Upvote/, /^Downvote/]) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement
      expect(button.disabled).toBe(true)
      fireEvent.click(button)
    }
    expect(onVote).not.toHaveBeenCalled()
  })
})

describe.each([
  ['VotePost', VotePost],
  ['VoteComment', VoteComment],
])('%s without onVote', (_name, Vote) => {
  // A Server Component can't send a function to the browser, so no handler may be on the
  // elements it returns. The static renderer ignores handlers, so this reads the element tree.
  it('puts no click handler on either arrow', () => {
    const inner = Vote({ count: '3', vote: 'none' }) as ReactElement<Record<string, unknown>>
    const group = (inner.type as (props: unknown) => ReactElement<{ children: ReactElement[] }>)(
      inner.props,
    )
    const buttons = group.props.children.filter(
      (child) => (child as ReactElement).type === VoteArrow,
    ) as ReactElement<{ onClick?: unknown }>[]
    expect(buttons).toHaveLength(2)
    for (const button of buttons) expect(button.props.onClick).toBeUndefined()
  })
})

describe('VoteArrow without onClick', () => {
  it('puts no click handler on the button', () => {
    const button = VoteArrow({
      direction: 'up',
      label: 'Upvote post',
      place: 'post',
      vote: 'none',
    }) as ReactElement<{ onClick?: unknown }>
    expect(button.type).toBe('button')
    expect(button.props.onClick).toBeUndefined()
  })
})
