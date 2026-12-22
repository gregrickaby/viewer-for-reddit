// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FlairPicker } from '@/components/design/post/flair-picker'

afterEach(cleanup)

const src = 'https://emoji.redditmedia.com/a/gold'

describe('FlairPicker', () => {
  it('draws emoji pictures in the choices and on the button, and names them readably', () => {
    render(
      <FlairPicker
        choices={[
          {
            id: 'gold',
            text: ':gold:',
            editable: false,
            parts: [{ kind: 'emoji', name: 'gold', src }],
          },
          {
            id: 'fix',
            text: ':redditgold: Workaround',
            editable: false,
            parts: [{ kind: 'text', text: 'Workaround' }],
          },
        ]}
        defaultValue="gold"
        id="flair"
      />,
    )
    expect(screen.getByRole('radio', { name: 'gold', hidden: true })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Workaround', hidden: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'gold' }).querySelector('img')).not.toBeNull()
    expect(document.body.textContent).not.toContain(':')
  })

  it('leaves an emoji beside words unnamed, so the words are the name', () => {
    render(
      <FlairPicker
        choices={[
          {
            id: 'fix',
            text: ':gold: Workaround',
            editable: false,
            parts: [
              { kind: 'emoji', name: 'gold', src },
              { kind: 'text', text: ' Workaround' },
            ],
          },
        ]}
        id="flair"
      />,
    )
    expect(screen.getByRole('radio', { name: 'Workaround', hidden: true })).toBeTruthy()
  })

  it("keeps Reddit's own words in the field that is sent", () => {
    render(
      <FlairPicker
        choices={[
          {
            id: 'fix',
            text: ':redditgold: Workaround',
            editable: true,
            parts: [{ kind: 'text', text: 'Workaround' }],
          },
        ]}
        defaultValue="fix"
        id="flair"
      />,
    )
    const field = screen.getByRole('textbox', { name: 'Flair text', hidden: true })
    expect((field as HTMLInputElement).value).toBe(':redditgold: Workaround')
  })
})
