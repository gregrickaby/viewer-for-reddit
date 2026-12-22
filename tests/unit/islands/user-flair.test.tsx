// @vitest-environment happy-dom

import { redirect } from 'next/navigation'
import { Component, type ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loadUserFlair = vi.fn()
const saveUserFlair = vi.fn()
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
vi.mock('@/app/actions/user-flair', () => ({ loadUserFlair, saveUserFlair }))

const { UserFlairControl } = await import('@/components/islands/user-flair')

const choices = [{ id: 'a', text: 'Fan', editable: false }]
const ready = { ok: true, data: { status: 'ready', choices } }

/** Keeps what reaches it, as Next's redirect boundary would. */
class Boundary extends Component<
  { children: ReactNode; caught: (error: unknown) => void },
  { failed: boolean }
> {
  override state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  override componentDidCatch(error: unknown) {
    this.props.caught(error)
  }
  override render() {
    return this.state.failed ? null : this.props.children
  }
}

const caught = vi.fn()

function draw() {
  render(
    <Boundary caught={caught}>
      <UserFlairControl
        avatar={null}
        editable
        flair={null}
        name="ferns"
        templateId={null}
        username="reader_one"
      />
    </Boundary>,
  )
  return () => fireEvent.click(screen.getByRole('button', { name: 'Edit user flair' }))
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name, hidden: true }))

beforeEach(() => {
  caught.mockReset()
  toast.mockReset()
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

  it('asks for a new sign-in once the session has ended', async () => {
    loadUserFlair.mockResolvedValue({ ok: false, error: { code: 'SIGNED_OUT', message: 'x' } })
    draw()()
    await waitFor(() => expect(document.body.textContent).toContain('Your sign-in has ended'))
    const link = screen.getByRole('link', { name: 'Sign in again', hidden: true })
    expect(link.getAttribute('href')).toBe('/api/auth/login?next=%2Fr%2Fferns')
  })

  it('toasts a failed save when the panel has been closed', async () => {
    saveUserFlair.mockResolvedValue({ ok: false, error: { message: 'No.' } })
    draw()()
    await screen.findByRole('radio', { name: 'Fan', hidden: true })
    const panel = document.querySelector('[popover]')!
    vi.spyOn(panel, 'matches').mockReturnValue(false)
    press('Clear Flair')
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'No.' }))
  })

  it("lets an ended session's redirect through, without calling it a failed save", async () => {
    // React reports what a boundary catches.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    saveUserFlair.mockImplementation(async () => redirect('/api/auth/signout?reason=expired'))
    draw()()
    await screen.findByRole('radio', { name: 'Fan', hidden: true })
    const panel = document.querySelector('[popover]')!
    vi.spyOn(panel, 'matches').mockReturnValue(false)
    press('Clear Flair')
    await waitFor(() =>
      expect(caught).toHaveBeenCalledWith(expect.objectContaining({ message: 'NEXT_REDIRECT' })),
    )
    expect(toast).not.toHaveBeenCalled()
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
