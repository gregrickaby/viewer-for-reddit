// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ id: string | null }>
let settle: ((result: Result) => void)[] = []
const send = () => vi.fn(() => new Promise<Result>((resolve) => settle.push(resolve)))
const postComment = send()
const editComment = send()
vi.mock('@/app/actions/comments', () => ({ postComment, editComment }))
vi.mock('@/lib/browser/toasts', () => ({ toast: vi.fn() }))
const { useOffline } = vi.hoisted(() => ({ useOffline: vi.fn() }))
vi.mock('next/offline', () => ({ useOffline }))

const { CommentBox } = await import('@/components/islands/comment-box')
const { CommentEdit } = await import('@/components/islands/comment-edit')
const { OfflineStatus } = await import('@/components/islands/offline-notice')

const ok: Result = { ok: true, data: { id: 'x' } }
const answer = () => act(async () => settle.shift()!(ok))

/** True when closing the page now would make the browser ask first. */
function warns() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

beforeEach(() => {
  settle = []
  useOffline.mockReturnValue(true)
})
afterEach(async () => {
  while (settle.length > 0) await answer()
  cleanup()
  vi.restoreAllMocks()
})

async function comment(text: string) {
  fireEvent.change(screen.getByLabelText('Comment'), { target: { value: text } })
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Comment' })))
}

const page = (box = true) => (
  <>
    <OfflineStatus />
    {box ? <CommentBox label="Comment" me="spez" parent="t3_abc" /> : null}
  </>
)

describe('closing the page while a comment waits offline', () => {
  it('asks first until every waiting comment has been sent', async () => {
    const add = vi.spyOn(window, 'addEventListener')
    const listening = () => add.mock.calls.filter(([type]) => type === 'beforeunload').length
    render(page())
    expect(listening()).toBe(0)
    await comment('One')
    await comment('Two')
    expect(warns()).toBe(true)
    await answer()
    expect(warns()).toBe(true)
    await answer()
    expect(warns()).toBe(false)
  })

  it('stays quiet while the send has a connection', async () => {
    useOffline.mockReturnValue(false)
    render(page())
    await comment('One')
    expect(warns()).toBe(false)
  })

  it('still asks when the box that sent it is gone', async () => {
    const { rerender } = render(page())
    await comment('One')
    rerender(page(false))
    expect(warns()).toBe(true)
  })

  it('asks for a waiting edit too', async () => {
    render(
      <>
        <OfflineStatus />
        <CommentEdit initial="Old" thing="t1_c1" />
      </>,
    )
    fireEvent.change(screen.getByLabelText('Edit comment'), { target: { value: 'New' } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save edit' })))
    expect(warns()).toBe(true)
    await answer()
    expect(warns()).toBe(false)
  })
})
