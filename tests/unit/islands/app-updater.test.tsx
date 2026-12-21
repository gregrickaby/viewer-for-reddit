// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { AppUpdater, CHECK_EVERY_MS, RELOADED_KEY } from '@/components/islands/app-updater'
import { DEPLOYMENT_MESSAGE, DEPLOYMENT_QUESTION } from '@/lib/service-worker'

const warn = vi.hoisted(() => vi.fn())
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn } } }))

const MORE_THAN_A_MINUTE = CHECK_EVERY_MS + 1000

let visibility: 'visible' | 'hidden'
let reload: Mock<() => void>
let messages: EventTarget
let postMessage: Mock<(...args: never[]) => unknown>
let update: Mock<(...args: never[]) => unknown>
let register: Mock<(...args: never[]) => unknown>
let unregister: Mock<(...args: never[]) => unknown>
/** What the worker answers when asked which deployment it carries. */
let answer: string | null

function install() {
  messages = new EventTarget()
  postMessage = vi.fn(() => {
    if (answer !== null) {
      messages.dispatchEvent(
        new MessageEvent('message', { data: { type: DEPLOYMENT_MESSAGE, id: answer } }),
      )
    }
  })
  update = vi.fn(async () => {})
  unregister = vi.fn(async () => true)
  const registration = { active: { postMessage }, update, unregister }
  register = vi.fn(async () => registration)
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      getRegistrations: vi.fn(async () => [registration]),
      addEventListener: messages.addEventListener.bind(messages),
      removeEventListener: messages.removeEventListener.bind(messages),
    },
  })
}

async function settle(ms = 1000) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

async function comeBack(away = MORE_THAN_A_MINUTE) {
  visibility = 'hidden'
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(away)
  visibility = 'visible'
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pageshow'))
    await vi.advanceTimersByTimeAsync(1000)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  answer = 'new'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
  reload = vi.fn<() => void>()
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { reload: () => reload() },
  })
  window.sessionStorage.clear()
  install()
})

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllEnvs()
  warn.mockClear()
})

function mount(props: { deploymentId?: string; enabled?: boolean } = {}) {
  return render(
    <AppUpdater deploymentId={props.deploymentId ?? 'old'} enabled={props.enabled ?? true} />,
  )
}

describe('AppUpdater', () => {
  it('registers /sw.js without letting the browser cache the script', async () => {
    mount()
    await settle()
    expect(register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' })
    expect(postMessage).toHaveBeenCalledWith({ type: DEPLOYMENT_QUESTION })
  })

  it('checks once per return, even when visibilitychange and pageshow both fire, and reloads once', async () => {
    mount()
    await settle()
    await comeBack()
    expect(update).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload when the worker carries the page’s own deployment', async () => {
    answer = 'old'
    mount()
    await settle()
    await comeBack()
    expect(reload).not.toHaveBeenCalled()
  })

  it('does nothing when it returns to hidden', async () => {
    mount()
    await settle()
    visibility = 'hidden'
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(update).not.toHaveBeenCalled()
  })

  it('checks at most once a minute', async () => {
    answer = 'old'
    mount()
    await settle()
    await comeBack(CHECK_EVERY_MS + 1000)
    await comeBack(10_000)
    expect(update).toHaveBeenCalledTimes(1)
    await comeBack(CHECK_EVERY_MS)
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('reloads at most once for each deployment in a tab', async () => {
    mount()
    await settle()
    window.sessionStorage.setItem(RELOADED_KEY, 'new')
    await comeBack()
    expect(reload).not.toHaveBeenCalled()
  })

  it('records the deployment it reloaded for', async () => {
    mount()
    await settle()
    await comeBack()
    expect(window.sessionStorage.getItem(RELOADED_KEY)).toBe('new')
  })

  it('still reloads when session storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    mount()
    await settle()
    await comeBack()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it.each(['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'])(
    'waits for the next return when the person starts with %s while it checks',
    async (name) => {
      update.mockImplementation(async () => {
        window.dispatchEvent(new Event(name))
      })
      mount()
      await settle()
      await comeBack()
      expect(reload).not.toHaveBeenCalled()
      update.mockImplementation(async () => {})
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    },
  )

  describe('never reloads over', () => {
    it.each([
      [
        'text in a text area',
        () => {
          const field = document.createElement('textarea')
          document.body.append(field)
          field.value = 'draft'
        },
      ],
      [
        'text in a search box',
        () => {
          const field = document.createElement('input')
          field.type = 'search'
          document.body.append(field)
          field.value = 'typed'
        },
      ],
      [
        'a text input with no type',
        () => {
          const field = document.createElement('input')
          document.body.append(field)
          field.value = 'typed'
        },
      ],
      [
        'an editor with text',
        () => {
          const editor = document.createElement('div')
          editor.setAttribute('contenteditable', 'true')
          editor.textContent = 'rich draft'
          document.body.append(editor)
        },
      ],
      [
        'an open dialog',
        () => {
          const dialog = document.createElement('dialog')
          dialog.setAttribute('open', '')
          document.body.append(dialog)
        },
      ],
      [
        'a form being sent',
        () => {
          const form = document.createElement('form')
          form.innerHTML = '<button aria-busy="true"></button>'
          document.body.append(form)
        },
      ],
      [
        'a playing video',
        () => {
          const video = document.createElement('video')
          Object.defineProperty(video, 'paused', { value: false })
          Object.defineProperty(video, 'ended', { value: false })
          document.body.append(video)
        },
      ],
    ])('%s', async (_name, setUp) => {
      mount()
      await settle()
      setUp()
      await comeBack()
      expect(reload).not.toHaveBeenCalled()
    })

    it('reloads on a later return once that is gone', async () => {
      mount()
      await settle()
      const field = document.createElement('textarea')
      document.body.append(field)
      field.value = 'draft'
      await comeBack()
      field.value = ''
      await comeBack(10_000)
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  describe('reloads past', () => {
    it.each([
      [
        'an empty editor',
        () => {
          const editor = document.createElement('div')
          editor.setAttribute('contenteditable', 'true')
          document.body.append(editor)
        },
      ],
      [
        'a box that still holds its starting text',
        () => {
          const field = document.createElement('textarea')
          field.defaultValue = 'saved comment'
          document.body.append(field)
        },
      ],
      [
        'a paused video',
        () => {
          document.body.append(document.createElement('video'))
        },
      ],
      [
        'a checkbox',
        () => {
          const box = document.createElement('input')
          box.type = 'checkbox'
          document.body.append(box)
        },
      ],
    ])('%s', async (_name, setUp) => {
      mount()
      await settle()
      setUp()
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('ignores messages that are not a deployment', async () => {
    answer = null
    mount()
    await settle()
    for (const data of [
      null,
      'text',
      { type: 'other', id: 'new' },
      { type: DEPLOYMENT_MESSAGE, id: 7 },
    ]) {
      messages.dispatchEvent(new MessageEvent('message', { data }))
    }
    await comeBack()
    expect(reload).not.toHaveBeenCalled()
  })

  it('logs a failed registration and carries on', async () => {
    register.mockRejectedValueOnce(new DOMException('no', 'SecurityError'))
    mount()
    await settle()
    expect(warn).toHaveBeenCalledWith('[sw:register-failed]', { name: 'SecurityError' })
    register.mockRejectedValueOnce('odd')
    cleanup()
    mount()
    await settle()
    expect(warn).toHaveBeenLastCalledWith('[sw:register-failed]', { name: 'unknown' })
  })

  it('stops listening when it unmounts', async () => {
    const view = mount()
    await settle()
    view.unmount()
    await comeBack()
    expect(update).not.toHaveBeenCalled()
  })

  it('does not register in development', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    mount()
    await settle()
    expect(register).not.toHaveBeenCalled()
  })

  it('does nothing in a browser without service workers', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: undefined })
    mount()
    await settle()
    expect(register).not.toHaveBeenCalled()
  })

  it('unregisters instead of registering when switched off, and shrugs off a failure', async () => {
    mount({ enabled: false })
    await settle()
    expect(unregister).toHaveBeenCalled()
    expect(register).not.toHaveBeenCalled()

    const getRegistrations = vi.fn(async () => {
      throw new Error('denied')
    })
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistrations },
    })
    cleanup()
    mount({ enabled: false })
    await settle()
    expect(getRegistrations).toHaveBeenCalled()
  })

  it('counts typing in a field as unsent text through the input event', async () => {
    const view = mount()
    await settle()
    const field = document.createElement('textarea')
    document.body.append(field)
    fireEvent.input(field, { target: { value: 'x' } })
    await comeBack()
    expect(reload).not.toHaveBeenCalled()
    view.unmount()
  })
})
