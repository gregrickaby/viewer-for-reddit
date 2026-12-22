// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { UserFlair, UserFlairForm } from '@/components/design/community/user-flair'

afterEach(cleanup)

const choices = [
  { id: 'a', text: 'Fan', editable: false },
  { id: 'b', text: 'Write your own', editable: true },
]

describe('UserFlair', () => {
  it('names the reader, shows their flair and reads the choices on the pencil', () => {
    const onEdit = vi.fn()
    render(
      <UserFlair
        avatar={null}
        editable
        flair={{ backgroundColor: null, textColor: 'dark', parts: [{ kind: 'text', text: 'Fan' }] }}
        onEdit={onEdit}
        panelId="p"
        username="reader_one"
      >
        inside
      </UserFlair>,
    )
    expect(document.body.textContent).toContain('u/reader_one')
    fireEvent.click(screen.getByRole('button', { name: 'Edit user flair' }))
    expect(onEdit).toHaveBeenCalled()
  })

  it('has no pencil when the reader can’t pick one', () => {
    render(
      <UserFlair avatar={null} editable={false} flair={null} panelId="p" username="r">
        inside
      </UserFlair>,
    )
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('UserFlairForm', () => {
  const draw = (props: Partial<Parameters<typeof UserFlairForm>[0]> = {}) =>
    render(
      <UserFlairForm
        choices={choices}
        onApply={vi.fn()}
        onClear={vi.fn()}
        status="ready"
        {...props}
      />,
    )

  it('offers words only on a flair that takes them, 64 at most, and sends them', () => {
    const onApply = vi.fn()
    draw({ current: { id: 'b', text: 'Mine' }, onApply })
    const words = screen.getByRole('textbox', { name: 'Flair text' }) as HTMLInputElement
    expect(words.value).toBe('Mine')
    expect(words.maxLength).toBe(64)
    fireEvent.submit(words.closest('form')!)
    const sent = onApply.mock.calls[0]![0] as FormData
    expect([sent.get('flairId'), sent.get('flairText')]).toEqual(['b', 'Mine'])
    fireEvent.click(screen.getByRole('radio', { name: 'Fan', hidden: true }))
    expect(screen.queryByRole('textbox', { hidden: true })).toBeNull()
  })

  it('clears, and says why a change failed', () => {
    const onClear = vi.fn()
    draw({ error: 'Nope.', onClear })
    fireEvent.click(screen.getByRole('button', { name: 'Clear Flair' }))
    expect(onClear).toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe('Nope.')
  })

  it.each([
    ['loading', 'Loading flair'],
    ['unavailable', "Couldn't load"],
    ['sign-in', 'sign in again'],
  ] as const)('says when it is %s', (status, words) => {
    draw({ status })
    expect(document.body.textContent).toContain(words)
  })

  it('says when there is nothing to pick', () => {
    draw({ choices: [] })
    expect(document.body.textContent).toContain('no flair you can pick')
  })
})
