// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadUserFlair = vi.fn()
const saveUserFlair = vi.fn()
vi.mock('@/app/actions/user-flair', () => ({ loadUserFlair, saveUserFlair }))

const { UserFlairControl } = await import('@/components/islands/user-flair')

const choices = [{ id: 'a', text: 'Fan', editable: false }]
const ready = { ok: true, data: { status: 'ready', choices } }

function draw() {
  render(
    <UserFlairControl
      avatar={null}
      editable
      flair={null}
      name="ferns"
      templateId={null}
      username="reader_one"
    />,
  )
  return () => fireEvent.click(screen.getByRole('button', { name: 'Edit user flair' }))
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name, hidden: true }))

beforeEach(() => {
  loadUserFlair.mockReset().mockResolvedValue(ready)
  saveUserFlair.mockReset().mockResolvedValue({ ok: true, data: undefined })
})
afterEach(cleanup)

describe('UserFlairControl', () => {
  it('reads the flairs only when the pencil is pressed, and once', async () => {
    const open = draw()
    expect(loadUserFlair).not.toHaveBeenCalled()
    open()
    await screen.findByRole('radio', { name: 'Fan', hidden: true })
    open()
    expect(loadUserFlair).toHaveBeenCalledTimes(1)
    expect(loadUserFlair).toHaveBeenCalledWith('ferns')
  })

  it('applies the pick and clears', async () => {
    draw()()
    fireEvent.click(await screen.findByRole('radio', { name: 'Fan', hidden: true }))
    press('Apply')
    await waitFor(() => expect(saveUserFlair).toHaveBeenCalled())
    expect(saveUserFlair.mock.calls[0]![0].get('name')).toBe('ferns')
    expect(saveUserFlair.mock.calls[0]![0].get('flairId')).toBe('a')
    const clear = screen.getByRole('button', { name: 'Clear Flair', hidden: true })
    await waitFor(() => expect(clear.hasAttribute('disabled')).toBe(false))
    press('Clear Flair')
    await waitFor(() => expect(saveUserFlair).toHaveBeenCalledTimes(2))
    expect(saveUserFlair.mock.calls[1]![0].get('flairId')).toBe('')
  })

  it.each([
    [
      'a refusal',
      () => saveUserFlair.mockResolvedValue({ ok: false, error: { message: 'No.' } }),
      'No.',
    ],
    ['a lost connection', () => saveUserFlair.mockRejectedValue(new Error('x')), "Couldn't save"],
  ])('shows %s', async (_, arrange, message) => {
    arrange()
    draw()()
    await screen.findByRole('radio', { name: 'Fan', hidden: true })
    press('Clear Flair')
    await waitFor(() => expect(document.body.textContent).toContain(message))
  })

  it.each([
    ['sign in again', { ok: false, error: { code: 'SCOPE', message: 'x' } }, 'sign in again'],
    ['a failed read', { ok: false, error: { code: 'REDDIT', message: 'x' } }, "Couldn't load"],
    [
      'a sign-in from before',
      { ok: true, data: { status: 'sign-in', choices: [] } },
      'sign in again',
    ],
  ])('says %s', async (_, result, words) => {
    loadUserFlair.mockResolvedValue(result)
    draw()()
    await waitFor(() => expect(document.body.textContent).toContain(words))
  })

  it('reads again after a dropped connection', async () => {
    loadUserFlair.mockRejectedValueOnce(new Error('x'))
    const open = draw()
    open()
    await waitFor(() => expect(document.body.textContent).toContain("Couldn't load"))
    open()
    await screen.findByRole('radio', { name: 'Fan', hidden: true })
  })
})
