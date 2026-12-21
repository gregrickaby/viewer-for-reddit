// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ActionForm } from '@/components/islands/action-form'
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
