// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const reload = vi.fn()
let learnReader: (reader: string, at: number) => void
let added: Array<[EventTarget, string, EventListenerOrEventListenerObject]> = []

/** A fresh document: nothing learned, nothing listening. */
async function newDocument() {
  for (const [target, type, listener] of added) target.removeEventListener(type, listener)
  added = []
  vi.resetModules()
  ;({ learnReader } = await import('@/lib/browser/reader'))
}

/** What another tab leaves behind, with or without the event this tab would get. */
function elsewhere(reader: string, { heard = true } = {}) {
  localStorage.setItem('reader', reader)
  if (heard) window.dispatchEvent(new StorageEvent('storage', { key: 'reader' }))
}

function show(state: 'visible' | 'hidden') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

function pageShow(persisted: boolean) {
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))
}

beforeEach(async () => {
  localStorage.clear()
  vi.spyOn(window.location, 'reload').mockImplementation(reload)
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target)
    vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
      added.push([target, type, listener])
      add(type, listener, options)
    })
  }
  await newDocument()
})

afterEach(() => reload.mockClear())

describe('the reader, across tabs', () => {
  it('is written where other tabs hear of it, and only when it changes', () => {
    const set = vi.spyOn(localStorage, 'setItem')
    learnReader('fern', 1)
    learnReader('fern', 2)
    expect(localStorage.getItem('reader')).toBe('fern')
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('reloads after a sign-out elsewhere', () => {
    learnReader('fern', 1)
    elsewhere('')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads after a switch of account elsewhere', () => {
    learnReader('fern', 1)
    elsewhere('moss')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('stays when another tab has the same reader', () => {
    learnReader('fern', 1)
    elsewhere('fern')
    show('visible')
    pageShow(true)
    expect(reload).not.toHaveBeenCalled()
  })

  it('never reloads a tab that learned no reader', () => {
    elsewhere('moss')
    show('visible')
    pageShow(true)
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads a page brought back from the back/forward cache', () => {
    learnReader('fern', 1)
    elsewhere('', { heard: false })
    pageShow(false)
    expect(reload).not.toHaveBeenCalled()
    pageShow(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads a tab woken after it missed the event', () => {
    learnReader('fern', 1)
    elsewhere('', { heard: false })
    show('hidden')
    expect(reload).not.toHaveBeenCalled()
    show('visible')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('leaves the tab that signs out to its own redirect', () => {
    learnReader('fern', 1)
    learnReader('', 2)
    show('visible')
    expect(localStorage.getItem('reader')).toBe('')
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not write an old name back over a sign-out it has heard of', () => {
    learnReader('fern', 1)
    elsewhere('', { heard: false })
    learnReader('fern', 2)
    expect(localStorage.getItem('reader')).toBe('')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reloads for a page kept from before the reader changed, and writes nothing', () => {
    learnReader('fern', 1)
    learnReader('', 2)
    learnReader('fern', 1)
    expect(localStorage.getItem('reader')).toBe('')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('settles after one reload, with no loop', async () => {
    learnReader('fern', 1)
    elsewhere('')
    expect(reload).toHaveBeenCalledTimes(1)

    reload.mockClear()
    await newDocument()
    learnReader('', 2)
    show('visible')
    pageShow(true)
    window.dispatchEvent(new StorageEvent('storage', { key: 'reader' }))
    expect(reload).not.toHaveBeenCalled()
  })

  it.each(['getItem', 'setItem'] as const)('does nothing when storage %s throws', (method) => {
    vi.spyOn(localStorage, method).mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    learnReader('fern', 1)
    learnReader('fern', 2)
    show('visible')
    pageShow(true)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does nothing when there is no storage', () => {
    vi.stubGlobal('localStorage', undefined)
    learnReader('fern', 1)
    learnReader('fern', 2)
    show('visible')
    expect(reload).not.toHaveBeenCalled()
  })
})
