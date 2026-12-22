import { Activity } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pullRead } from '@/lib/browser/pull-refresh'

const loadPulled = vi.fn()
const pollThreadLive = vi.fn()
vi.mock('@/app/actions/pull', () => ({ loadPulled }))
vi.mock('@/app/actions/thread-live', () => ({ pollThreadLive }))

const { LiveBody, LiveComments, LiveCount, LiveThread } =
  await import('@/components/islands/live-thread')
const { POLL_MS } = await import('@/components/islands/hooks/use-polling')
const { Pulled } = await import('@/components/islands/pulled')

beforeEach(() => {
  vi.useFakeTimers()
  pollThreadLive.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** A thread as a read draws it: its comments, and where polling continues from. */
function thread(since: number, comments: string[]) {
  return (
    <LiveThread bodyHash="h" cursor={{ since, seen: [] }} id="abc">
      <LiveComments rendered={comments} />
      <p data-count>
        <LiveCount initial={since} noun="comment" />
      </p>
      <p data-body>
        <LiveBody>body {since}</LiveBody>
      </p>
      <ul>
        {comments.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </LiveThread>
  )
}

function answer(since: number, comments: string[]) {
  return {
    ok: true,
    data: {
      items: comments.map((id) => ({ id, createdUtc: since, node: <li key={id}>{id}</li> })),
      cursor: { since, seen: [] },
      bodyHash: 'h',
      body: null,
      numComments: 1,
    },
  }
}

const page = (mode: 'visible' | 'hidden' = 'visible') => (
  <Activity mode={mode}>
    <Pulled request={{ type: 'thread', id: 'abc', focus: null, search: {} }}>
      {thread(1, [])}
    </Pulled>
  </Activity>
)

const shown = () => [...document.querySelectorAll('li')].map((li) => li.textContent)
const poll = () => act(async () => vi.advanceTimersByTimeAsync(POLL_MS))
const lastSince = () => pollThreadLive.mock.calls.at(-1)![0].cursor.since

async function pull() {
  const read = await pullRead(false)!()
  await act(async () => read.apply())
}

describe('a watched thread after a pull to refresh', () => {
  it('shows a streamed comment the pulled thread holds only once', async () => {
    pollThreadLive.mockResolvedValueOnce(answer(2, ['new'])).mockResolvedValue(answer(2, []))
    loadPulled.mockResolvedValue({ ok: true, data: thread(5, ['new']) })
    render(page())
    await poll()
    await pull()
    expect(shown()).toEqual(['new'])
  })

  it('keeps its place in the stream when the page is hidden and shown', async () => {
    loadPulled.mockResolvedValue({ ok: true, data: thread(5, []) })
    pollThreadLive.mockResolvedValueOnce(answer(9, ['later'])).mockResolvedValue(answer(9, []))
    const view = render(page())
    await pull()
    await poll()
    view.rerender(page('hidden'))
    view.rerender(page())
    await act(async () => vi.advanceTimersByTimeAsync(POLL_MS * 4))
    expect(lastSince()).toBe(9)
    expect(shown()).toEqual(['later'])
  })

  it('shows the pulled count and body over the last poll, paused too', async () => {
    const polled = answer(2, [])
    pollThreadLive.mockResolvedValue({
      ok: true,
      data: { ...polled.data, numComments: 9, body: { node: 'polled body' } },
    })
    loadPulled.mockResolvedValue({ ok: true, data: thread(5, []) })
    render(page())
    await poll()
    const text = (name: string) => document.querySelector(`[data-${name}]`)!.textContent
    expect([text('count'), text('body')]).toEqual(['9 comments', 'polled body'])
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await pull()
    expect([text('count'), text('body')]).toEqual(['5 comments', 'body 5'])
  })

  describe('with a reply box on a streamed comment', () => {
    const copy = (from: string) => (
      <li data-from={from} id="c-new">
        <details data-reply="">
          <summary>Reply</summary>
          <textarea aria-label={`${from} reply`} defaultValue="" />
        </details>
      </li>
    )
    const streamed = answer(2, ['new'])
    streamed.data.items[0]!.node = <ol key="new">{copy('stream')}</ol>
    const pulled = (
      <LiveThread bodyHash="h" cursor={{ since: 5, seen: [] }} id="abc">
        <LiveComments rendered={['new']} />
        <ol>{copy('page')}</ol>
      </LiveThread>
    )
    const drawn = (from: string) => document.querySelector<HTMLElement>(`[data-from="${from}"]`)
    const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'stream reply' })

    async function open() {
      pollThreadLive.mockResolvedValueOnce(streamed).mockResolvedValue(answer(2, []))
      render(page())
      await poll()
      drawn('stream')!.querySelector('details')!.open = true
    }

    it('keeps the box, open and empty, and hides the pulled copy', async () => {
      loadPulled.mockResolvedValue({ ok: true, data: pulled })
      await open()
      const before = box()
      await pull()
      expect(box()).toBe(before)
      expect(drawn('stream')!.querySelector('details')!.open).toBe(true)
      expect(drawn('page')!.style.display).toBe('none')
    })

    it('reads nothing while a reply is typed there', async () => {
      loadPulled.mockReset()
      await open()
      fireEvent.change(box(), { target: { value: 'half typed' } })
      const read = await pullRead(false)!()
      expect(read.error).toBe('Send or clear your comment first.')
      expect(loadPulled).not.toHaveBeenCalled()
      expect(box().value).toBe('half typed')
    })

    it('keeps the page when the session has ended', async () => {
      const error = { code: 'SIGNED_OUT', message: 'Reddit needs you to sign in again.' }
      loadPulled.mockResolvedValue({ ok: false, error })
      await open()
      const before = box()
      const read = await pullRead(false)!()
      await act(async () => read.apply())
      expect(read.error).toBe(error.message)
      expect(box()).toBe(before)
    })
  })

  it('shows once what a poll asked before the pull finds after it', async () => {
    let finish!: (value: unknown) => void
    pollThreadLive.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    loadPulled.mockResolvedValue({ ok: true, data: thread(5, ['held']) })
    render(page())
    await poll()
    await pull()
    await act(async () => finish(answer(2, ['held'])))
    expect(shown()).toEqual(['held'])
  })
})
