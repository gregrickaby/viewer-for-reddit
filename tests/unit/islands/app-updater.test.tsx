import type { ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { MenuPanel } from '@/components/design/ui/menu-panel'
import { ActionForm } from '@/components/islands/action-form'
import { AppUpdater, CHECK_EVERY_MS, RELOADED_KEY } from '@/components/islands/app-updater'
import { DEPLOYMENT_MESSAGE, DEPLOYMENT_QUESTION } from '@/lib/browser/service-worker'

const warn = vi.hoisted(() => vi.fn())
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn } } }))
vi.mock('@/lib/browser/toasts', () => ({ toast: vi.fn() }))

/** A Server Action held open until the test settles it. */
const sent = vi.hoisted(() => {
  const waiting: { resolve: (result: unknown) => void; reject: (error: unknown) => void }[] = []
  return {
    waiting,
    action: () =>
      new Promise<never>((resolve, reject) => {
        waiting.push({ resolve: resolve as (result: unknown) => void, reject })
      }),
  }
})
vi.mock('@/app/actions/comments', () => ({
  postComment: sent.action,
  editComment: sent.action,
  deleteCommentForm: sent.action,
}))
vi.mock('@/app/actions/things', () => ({
  vote: sent.action,
  setSaved: sent.action,
  setHidden: sent.action,
  setFollowed: sent.action,
  report: sent.action,
  copyMarkdown: sent.action,
}))
vi.mock('@/app/actions/settings', () => ({ setTheme: sent.action }))
vi.mock('@/app/actions/submit', () => ({ createPost: sent.action, prepareUpload: sent.action }))

const { CommentBox } = await import('@/components/islands/comment-box')
const { Vote } = await import('@/components/islands/vote')
const { CommentMenu } = await import('@/components/islands/comment-menu')
const { CommentEdit } = await import('@/components/islands/comment-edit')
const { PostCardHost, usePostActions } = await import('@/components/islands/post-card-host')
const { PostForm } = await import('@/components/islands/post-form')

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
    value: { reload: () => reload(), search: '' },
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

  it('waits while files are chosen for a post, on this page or a kept one', async () => {
    const kept = document.createElement('div')
    kept.style.display = 'none'
    kept.innerHTML = '<ol data-chosen-files=""><li></li></ol>'
    document.body.append(kept)
    mount()
    await settle()
    await comeBack()
    expect(reload).not.toHaveBeenCalled()
    kept.remove()
    await comeBack()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  describe('a reader past the first page of a list', () => {
    /** A later page of a list, with its top this far down the window. */
    function laterPage(top: number, within: HTMLElement = document.body) {
      const list = document.createElement('ol')
      list.dataset.laterPage = ''
      vi.spyOn(list, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect)
      within.append(list)
    }

    async function reloads() {
      mount()
      await settle()
      await comeBack()
      return reload.mock.calls.length > 0
    }

    it.each([
      ['in view', 300],
      ['above the window', -4000],
    ])('keeps the page when a later page is %s', async (_where, top) => {
      laterPage(top)
      expect(await reloads()).toBe(false)
    })

    it('updates when a later page is loaded but still below the window', async () => {
      laterPage(window.innerHeight + 500)
      expect(await reloads()).toBe(true)
    })

    it('updates on another page, past the list it left', async () => {
      const kept = document.createElement('div')
      kept.style.display = 'none'
      document.body.append(kept)
      laterPage(0, kept)
      expect(await reloads()).toBe(true)
    })

    it.each(['?after=t3_abc', '?sort=new&before=t3_abc'])(
      'keeps a page that starts further down (%s)',
      async (search) => {
        Object.assign(window.location, { search })
        expect(await reloads()).toBe(false)
      },
    )
  })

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
        'an embedded player, which only its own page knows the position of',
        () => {
          document.body.append(document.createElement('iframe'))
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

  describe('a write still being sent', () => {
    function Hide() {
      const { hide } = usePostActions()
      return (
        <button onClick={hide} type="button">
          Hide
        </button>
      )
    }

    async function press(name: string | RegExp) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name, hidden: true }))
      })
    }

    async function answerAll() {
      await act(async () => {
        for (const write of sent.waiting.splice(0)) {
          write.resolve({ ok: false, error: { code: 'REDDIT', message: 'No.' } })
        }
      })
    }

    async function expectNoReloadUntilAnswered() {
      await comeBack()
      expect(reload).not.toHaveBeenCalled()
      // A refused comment puts its draft back, which is unsent text of its own.
      await answerAll()
      for (const field of document.querySelectorAll('textarea')) field.value = ''
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    }

    async function show(ui: ReactNode) {
      render(ui)
      mount()
      await settle()
    }

    afterEach(answerAll)

    it('waits for a comment, whose box is already empty', async () => {
      await show(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
      fireEvent.change(screen.getByLabelText('Comment'), { target: { value: 'Hello' } })
      await press('Comment')
      expect((screen.getByLabelText('Comment') as HTMLTextAreaElement).value).toBe('')
      await expectNoReloadUntilAnswered()
    })

    it('keeps a refused post, whose words are still unsent', async () => {
      await show(<PostForm picker={null} reader="me" sr="pics" />)
      fireEvent.change(screen.getByRole('textbox', { name: /^Title/ }), {
        target: { value: 'Hello' },
      })
      await act(async () => fireEvent.submit(screen.getByRole('form', { name: 'Create post' })))
      await act(async () =>
        sent.waiting.splice(0)[0]!.resolve({
          ok: false,
          error: { code: 'REDDIT', message: 'No.' },
          field: null,
          values: { sr: 'pics', title: 'Hello', url: '', text: '', nsfw: false, spoiler: false },
        }),
      )
      await comeBack()
      expect(reload).not.toHaveBeenCalled()
    })

    it('waits for a vote, even once its card is gone', async () => {
      const card = render(<Vote fullname="t3_abc" hideScore={false} likes={0} score={1} />)
      mount()
      await settle()
      await press(/upvote/i)
      card.unmount()
      await expectNoReloadUntilAnswered()
    })

    it('counts a rejected write as finished', async () => {
      await show(<Vote fullname="t3_abc" hideScore={false} likes={0} score={1} />)
      await press(/upvote/i)
      await act(async () => sent.waiting.splice(0)[0]!.reject(new TypeError('offline')))
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('waits for a hide', async () => {
      await show(
        <PostCardHost fullname="t3_abc" id="abc">
          <Hide />
        </PostCardHost>,
      )
      await press('Hide')
      await comeBack()
      expect(reload).not.toHaveBeenCalled()
      await act(async () => sent.waiting.splice(0)[0]!.resolve({ ok: true, data: {} }))
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('waits for a save from a comment menu', async () => {
      await show(
        <CommentMenu
          editPanelId={null}
          fullname="t1_c1"
          gone={false}
          id="c1"
          mine={false}
          permalink="/r/a/comments/b/c/d/"
          post={null}
          postId="abc"
          saved={false}
        />,
      )
      await press(/save/i)
      expect(sent.waiting).toHaveLength(1)
      await expectNoReloadUntilAnswered()
    })

    it('waits for an edit, whose new text stays in the box while it sends', async () => {
      await show(<CommentEdit initial="old" thing="t1_c1" />)
      fireEvent.change(screen.getByLabelText('Edit comment'), { target: { value: 'new text' } })
      await press('Save edit')
      expect(sent.waiting).toHaveLength(1)
      await comeBack()
      expect(reload).not.toHaveBeenCalled()
    })

    it('waits for a form that reports its own errors', async () => {
      await show(
        <ActionForm action={sent.action}>
          <button type="submit">Delete</button>
        </ActionForm>,
      )
      await press('Delete')
      await expectNoReloadUntilAnswered()
    })
  })

  describe('a server it has not heard from', () => {
    async function learnOfNewerWhileBusy() {
      mount()
      await settle()
      const field = document.createElement('textarea')
      document.body.append(field)
      field.value = 'draft'
      await comeBack()
      field.value = ''
    }

    it.each([
      ['a minute later', MORE_THAN_A_MINUTE],
      ['within the minute', 10_000],
    ])('does not reload when the check fails %s', async (_name, away) => {
      await learnOfNewerWhileBusy()
      update.mockRejectedValue(new TypeError('offline'))
      await comeBack(away)
      expect(reload).not.toHaveBeenCalled()
      expect(update).toHaveBeenCalledTimes(2)
    })
  })

  describe('a slow check', () => {
    const slow = () => new Promise<void>((resolve) => setTimeout(resolve, 3000))

    it('gives up once the return is stale, and reloads on the next one', async () => {
      update.mockImplementationOnce(slow)
      mount()
      await settle()
      await comeBack()
      await settle(5000)
      expect(reload).not.toHaveBeenCalled()
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    })

    it('does not reload a tab that was hidden again while it checked', async () => {
      update.mockImplementation(() => new Promise<void>((resolve) => setTimeout(resolve, 1200)))
      mount()
      await settle()
      await comeBack()
      visibility = 'hidden'
      document.dispatchEvent(new Event('visibilitychange'))
      await settle()
      expect(reload).not.toHaveBeenCalled()
    })

    it('is not blocked for good by a check that never answers', async () => {
      update.mockImplementationOnce(() => new Promise(() => {}))
      mount()
      await settle()
      await comeBack()
      await comeBack()
      expect(reload).toHaveBeenCalledTimes(1)
    })
  })

  it('does not reload over an open menu panel', async () => {
    render(
      <MenuPanel id="panel" placement="centered" title="Report">
        <p>Why?</p>
      </MenuPanel>,
    )
    let open = true
    const original = HTMLElement.prototype.matches
    const matches = vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (
      this: HTMLElement,
      selector: string,
    ) {
      return selector === ':popover-open'
        ? open && this.id === 'panel'
        : original.call(this, selector)
    })
    mount()
    await settle()
    await comeBack()
    expect(reload).not.toHaveBeenCalled()
    open = false
    await comeBack()
    expect(reload).toHaveBeenCalledTimes(1)
    matches.mockRestore()
  })

  it.each([
    ['reloads past a muted loop', true, true, 1],
    ['waits for a loop with sound', false, true, 0],
    ['waits for a muted video that ends', true, false, 0],
  ])('%s', async (_name, muted, loop, reloads) => {
    mount()
    await settle()
    const video = document.createElement('video')
    Object.defineProperty(video, 'paused', { value: false })
    video.muted = muted
    video.loop = loop
    document.body.append(video)
    await comeBack()
    expect(reload).toHaveBeenCalledTimes(reloads)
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
