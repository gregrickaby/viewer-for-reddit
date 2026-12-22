import { Activity } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ActionForm } from '@/components/islands/action-form'
import { PendingButton } from '@/components/islands/pending-button'
import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<unknown>

const ok: Result = { ok: true, data: {} }
const failure: Result = { ok: false, error: { code: 'REDDIT', message: 'Reddit said no.' } }

afterEach(cleanup)

async function submit(result: Result, success?: string) {
  const action = vi.fn(async (_state: Result | null, _data: FormData) => result)
  render(
    <ActionForm action={action} success={success}>
      <input defaultValue="Plants" name="name" />
      <button type="submit">Save</button>
    </ActionForm>,
  )
  await act(async () => {
    fireEvent.submit(screen.getByRole('button', { name: 'Save' }).closest('form')!)
  })
  return action
}

describe('a form that reports errors', () => {
  it('sends the fields to the action and says when it worked', async () => {
    const action = await submit(ok, 'Saved.')
    expect(action).toHaveBeenCalledOnce()
    expect(action.mock.calls[0]![1].get('name')).toBe('Plants')
    expect(screen.getByRole('status').textContent).toBe('Saved.')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stays quiet on success when there is no message for it', async () => {
    await submit(ok)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it("shows Reddit's reason when it fails", async () => {
    await submit(failure, 'Saved.')
    expect(screen.getByRole('alert').textContent).toBe('Reddit said no.')
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('what was typed', () => {
  async function send(action: () => Promise<Result>) {
    render(
      <ActionForm action={vi.fn(action)}>
        <input defaultValue="" name="name" />
        <button type="submit">Save</button>
      </ActionForm>,
    )
    const input = screen.getByRole('textbox') as HTMLInputElement
    input.value = 'Plants'
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })))
    return input
  }

  it('stays in the fields when the submit fails', async () => {
    expect((await send(async () => failure)).value).toBe('Plants')
  })

  it('stays in the fields, with a reason, when the connection drops', async () => {
    const input = await send(() => Promise.reject(new Error('offline')))
    expect(screen.getByRole('alert').textContent).toBe("Couldn't reach the server. Try again.")
    expect(input.value).toBe('Plants')
  })

  it('clears once the submit works', async () => {
    expect((await send(async () => ok)).value).toBe('')
  })

  it('keeps new text when a kept page is shown again', async () => {
    const page = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <ActionForm action={succeed}>
          <input defaultValue="" name="name" />
          <button type="submit">Save</button>
        </ActionForm>
      </Activity>
    )
    const succeed = async () => ok
    const { rerender } = render(page('visible'))
    const input = screen.getByRole('textbox') as HTMLInputElement
    input.value = 'Plants'
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save' })))
    expect(input.value).toBe('')
    input.value = 'Ferns'
    await act(async () => rerender(page('hidden')))
    await act(async () => rerender(page('visible')))
    expect(input.value).toBe('Ferns')
  })

  it('marks the form and its button busy while sending', async () => {
    let settle!: (result: Result) => void
    render(
      <ActionForm action={() => new Promise<Result>((resolve) => (settle = resolve))}>
        <PendingButton>Save</PendingButton>
      </ActionForm>,
    )
    const button = screen.getByRole('button', { name: 'Save' })
    await act(async () => fireEvent.click(button))
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.closest('form')!.getAttribute('aria-busy')).toBe('true')
    await act(async () => settle(ok))
    expect(button.getAttribute('aria-busy')).toBe('false')
  })
})
