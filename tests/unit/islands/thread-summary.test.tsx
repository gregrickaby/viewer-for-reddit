// @vitest-environment happy-dom

import { Activity } from 'react'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
const warn = vi.fn()
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn } } }))

const { ThreadSummary } = await import('@/components/islands/thread-summary')

type Listener = (event: { loaded: number }) => void

interface CreateOptions {
  monitor?: (m: { addEventListener: (type: string, listener: Listener) => void }) => void
}

interface FakeSummarizer {
  inputQuota: number
  measureInputUsage: (input: string) => Promise<number>
  summarizeStreaming: (input: string, options?: { signal: AbortSignal }) => AsyncIterable<string>
  destroy: () => void
}

interface Stub {
  availability: Mock<() => Promise<string>>
  create: Mock<(options: CreateOptions) => Promise<FakeSummarizer>>
  destroy: Mock<() => void>
  inputs: string[]
  chunks: string[]
  quota: number
  fail: boolean
  progress: Listener | null
}

let stub: Stub

async function fakeCreate(options: CreateOptions): Promise<FakeSummarizer> {
  options.monitor?.({ addEventListener: (_type, listener) => (stub.progress = listener) })
  return {
    inputQuota: stub.quota,
    measureInputUsage: async (input) => input.length,
    summarizeStreaming(input) {
      stub.inputs.push(input)
      return (async function* () {
        for (const chunk of stub.chunks) yield chunk
        if (stub.fail) throw new Error('model crashed')
      })()
    },
    destroy: stub.destroy,
  }
}

function installSummarizer(availability = 'available') {
  stub = {
    availability: vi.fn(async () => availability),
    create: vi.fn(fakeCreate),
    destroy: vi.fn(),
    inputs: [],
    chunks: ['* Pizza at Mario', "'s wins.\n", '* <b>Crust</b> matters.'],
    quota: 1_000_000,
    fail: false,
    progress: null,
  }
  vi.stubGlobal('Summarizer', stub)
}

/**
 * A post page's markup: the post card, then comments, one of them removed. Before it, a
 * page Next keeps hidden after you leave it, with the same post id and other comments.
 */
function pageMarkup(count: number) {
  const comments = Array.from(
    { length: count },
    (_, i) =>
      `<li><article data-comment-author="user${i}" data-comment-depth="0" data-comment-score="${100 - i}">
        <details open><summary>u/user${i}</summary>
          <div><div data-reddit-html=""><p>Comment number ${i}.</p></div><footer>Reply Link</footer></div>
        </details></article></li>`,
  ).join('')
  document.body.innerHTML = `
    <div hidden>
      <article aria-labelledby="post-abc-title"><h1 id="post-abc-title">Best pizza?</h1>
        <div data-reddit-html=""><p>An older page.</p></div></article>
      <section id="comments"><ol><li><article data-comment-author="ghost" data-comment-depth="0">
        <details open><summary>u/ghost</summary><div><div data-reddit-html=""><p>Boo.</p></div></div>
      </details></article></li></ol></section>
    </div>
    <div>
      <article aria-labelledby="post-abc-title"><h1 id="post-abc-title">Best pizza?</h1>
        <div data-reddit-html=""><p>Looking for a slice. <label data-spoiler=""><input type="checkbox"><span>Mario wins</span></label></p></div></article>
      <section id="comments"><div id="island"></div><ol>${comments}
        <li><article><details open><summary>[deleted]</summary>
          <div><p>Deleted by its author.</p></div></details></article></li>
      </ol></section>
    </div>`
}

function renderIsland(count = 25) {
  pageMarkup(count)
  return render(<ThreadSummary commentCount={count} postId="abc" title="Best pizza?" />, {
    container: document.getElementById('island')!,
  })
}

const settle = () => act(async () => {})
const island = () => within(document.getElementById('island')!)
const tap = () =>
  act(async () => {
    fireEvent.click(island().getByRole('button', { name: 'Summarize' }))
  })

beforeEach(() => {
  // happy-dom has no popovers, and the button's tooltip opens one when focus returns to it.
  HTMLElement.prototype.showPopover = () => {}
  HTMLElement.prototype.hidePopover = () => {}
  toast.mockClear()
  warn.mockClear()
})

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'showPopover')
  Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover')
})

describe('ThreadSummary', () => {
  it('streams key points into a labeled panel as text', async () => {
    installSummarizer()
    renderIsland()
    await settle()
    expect(island().queryByText(/downloads a model/)).toBeNull()
    await tap()

    expect(document.activeElement).toBe(island().getByRole('heading', { name: 'Summary' }))
    expect(island().getByRole('list').parentElement!.getAttribute('aria-live')).toBe('polite')
    const items = island()
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(items).toEqual(["Pizza at Mario's wins.", '<b>Crust</b> matters.'])
    expect(document.querySelector('#island b')).toBeNull()
    expect(island().getByText(/made on this device/i)).toBeTruthy()
    expect(island().getByText('Covers all 25 comments on this page.')).toBeTruthy()

    expect(stub.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'key-points', format: 'plain-text', outputLanguage: 'en' }),
    )
    const input = stub.inputs[0]!
    expect(input).toContain('Title: Best pizza?')
    expect(input).toContain('Post: Looking for a slice. [spoiler]')
    expect(input).not.toContain('Mario wins')
    expect(input).toContain('- u/user0 (100 points): Comment number 0.')
    expect(input).not.toContain('Reply Link')
    expect(input).not.toContain('Deleted by its author')
    expect(input).not.toContain('older page')
    expect(input).not.toContain('ghost')
  })

  it('describes the Summarize button with a tooltip, without changing its name', async () => {
    installSummarizer()
    renderIsland()
    await settle()
    const button = island().getByRole('button', { name: 'Summarize' })
    const tip = document.getElementById(button.getAttribute('aria-describedby') ?? '')
    expect(tip?.getAttribute('role')).toBe('tooltip')
    expect(tip?.textContent).toBe(
      "Uses your browser's built-in AI, like Google Chrome's. Comments stay on your device.",
    )
  })

  it('renders nothing on the server or in a browser without the API', async () => {
    expect(renderToString(<ThreadSummary commentCount={50} postId="abc" title="T" />)).toBe('')
    const { container } = renderIsland()
    await settle()
    expect(container.innerHTML).toBe('')
  })

  it('renders nothing on a thread under the threshold', async () => {
    installSummarizer()
    const { container } = renderIsland(5)
    await settle()
    expect(container.innerHTML).toBe('')
    expect(stub.availability).not.toHaveBeenCalled()
  })

  it('renders nothing when the device cannot run the model', async () => {
    installSummarizer('unavailable')
    const { container } = renderIsland()
    await settle()
    expect(container.innerHTML).toBe('')
  })

  it('renders nothing when the availability check fails', async () => {
    installSummarizer()
    stub.availability.mockRejectedValueOnce(new Error('nope'))
    const { container } = renderIsland()
    await settle()
    expect(container.innerHTML).toBe('')
  })

  it('trims a long thread to the quota and says how much it covers', async () => {
    installSummarizer()
    stub.quota = 600
    renderIsland(40)
    await settle()
    await tap()

    const covers = island().getByText(/^Covers \d+ of 40 comments on this page/)
    const kept = Number(/Covers (\d+)/.exec(covers.textContent!)![1])
    expect(kept).toBeGreaterThan(0)
    expect(kept).toBeLessThan(40)
    expect(stub.inputs[0]!.length).toBeLessThanOrEqual(600)
    expect(stub.inputs[0]).toContain('u/user0 ')
    expect(stub.inputs[0]).not.toContain('u/user39 ')
  })

  it('shows the model download progress the tap starts', async () => {
    installSummarizer('downloadable')
    let finish: () => void = () => {}
    stub.create.mockImplementation(async (options) => {
      const summarizer = fakeCreate(options)
      await new Promise<void>((resolve) => (finish = resolve))
      return summarizer
    })
    renderIsland()
    await settle()
    expect(island().getByText('The first summary downloads a model to this device.')).toBeTruthy()
    await tap()

    await act(async () => stub.progress?.({ loaded: 0.42 }))
    const status = island().getByRole('status')
    expect(status.textContent).toBe('Downloading the summary model 42%')
    expect(status.querySelector('[aria-hidden="true"]')!.textContent).toBe('42%')
    await act(async () => stub.progress?.({ loaded: 0.421 }))
    expect(island().getByRole('status')).toBe(status)
    expect(island().getByRole('progressbar').getAttribute('value')).toBe('0.42')

    await act(async () => finish())
    expect(island().getAllByRole('listitem')).toHaveLength(2)

    // The model is on the device now, so a second summary skips the download step.
    await act(async () => {
      fireEvent.click(island().getByRole('button', { name: 'Close summary' }))
    })
    expect(island().queryByText(/downloads a model/)).toBeNull()
    await tap()
    expect(island().queryByText(/Downloading/)).toBeNull()
    expect(island().getByText('Summarizing…')).toBeTruthy()
    expect(island().queryByText(/^Covers/)).toBeNull()
    await act(async () => finish())
  })

  it('closes the panel and shows a toast when summarizing fails', async () => {
    installSummarizer()
    stub.fail = true
    renderIsland()
    await settle()
    await tap()

    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't summarize this thread.",
    })
    expect(warn).toHaveBeenCalledWith('[thread:summary_error]', { reason: 'Error: model crashed' })
    expect(island().queryByRole('list')).toBeNull()
    expect(stub.destroy).toHaveBeenCalled()
    expect(document.activeElement).toBe(island().getByRole('button', { name: 'Summarize' }))
  })

  it('leaves focus where the reader moved it when a run fails', async () => {
    installSummarizer()
    let fail: () => void = () => {}
    stub.create.mockImplementation(async (options) => ({
      ...(await fakeCreate(options)),
      summarizeStreaming: () =>
        (async function* () {
          await new Promise<void>((resolve) => (fail = resolve))
          yield ''
          throw new Error('model crashed')
        })(),
    }))
    renderIsland()
    await settle()
    await tap()

    const reply = document.createElement('textarea')
    document.body.append(reply)
    reply.focus()
    await act(async () => fail())

    expect(toast).toHaveBeenCalled()
    expect(document.activeElement).toBe(reply)
  })

  it('stops and closes the panel on Close, without a toast', async () => {
    installSummarizer()
    let release: () => void = () => {}
    stub.chunks = ['* First point\n']
    stub.create.mockImplementation(async (options) => {
      const summarizer = await fakeCreate(options)
      return {
        ...summarizer,
        summarizeStreaming: (input, options) =>
          (async function* () {
            yield* summarizer.summarizeStreaming(input)
            await new Promise<void>((resolve) => (release = resolve))
            if (options?.signal.aborted) throw options.signal.reason
          })(),
      }
    })
    renderIsland()
    await settle()
    await tap()
    expect(island().getByRole('listitem').textContent).toBe('First point')
    expect(island().getByRole('list').parentElement!.getAttribute('aria-busy')).toBe('true')

    await act(async () => {
      fireEvent.click(island().getByRole('button', { name: 'Close summary' }))
      release()
    })
    expect(island().queryByRole('list')).toBeNull()
    expect(stub.destroy).toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(island().getByRole('button', { name: 'Summarize' }))
  })

  it('drops an unfinished run when Activity hides the page, without taking focus on return', async () => {
    installSummarizer()
    stub.chunks = []
    stub.create.mockImplementation(async (options) => ({
      ...(await fakeCreate(options)),
      summarizeStreaming: (_input, opts) =>
        (async function* () {
          await new Promise((_resolve, reject) =>
            opts?.signal.addEventListener('abort', () => reject(opts.signal.reason)),
          )
          yield ''
        })(),
    }))
    pageMarkup(25)
    const container = document.getElementById('island')!
    const view = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <ThreadSummary commentCount={25} postId="abc" title="Best pizza?" />
      </Activity>
    )
    const { rerender } = render(view('visible'), { container })
    await settle()
    await tap()
    expect(island().getByText('Summarizing…')).toBeTruthy()

    await act(async () => rerender(view('hidden')))
    ;(document.activeElement as HTMLElement | null)?.blur()
    await act(async () => rerender(view('visible')))

    const button = island().getByRole('button', { name: 'Summarize' })
    expect(document.activeElement).not.toBe(button)
    expect(stub.destroy).toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('keeps a finished summary when Activity hides and shows the page', async () => {
    installSummarizer()
    pageMarkup(25)
    const container = document.getElementById('island')!
    const view = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <ThreadSummary commentCount={25} postId="abc" title="Best pizza?" />
      </Activity>
    )
    const { rerender } = render(view('visible'), { container })
    await settle()
    await tap()
    ;(document.activeElement as HTMLElement | null)?.blur()

    await act(async () => rerender(view('hidden')))
    await act(async () => rerender(view('visible')))

    expect(island().getAllByRole('listitem')).toHaveLength(2)
    expect(document.activeElement).toBe(document.body)
  })
})
