// @vitest-environment happy-dom

import { act, cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from 'storybook/test'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { VideoPlayer } from '@/components/design/media/video-player'

beforeAll(async () => {
  await (await import('@/components/design/media/video-player')).loadVideoControls()
})

const playing = new WeakSet<HTMLMediaElement>()
const muted = new WeakSet<HTMLMediaElement>()
let keyboardFocus = false

beforeEach(() => {
  keyboardFocus = false
  const proto = HTMLMediaElement.prototype
  vi.spyOn(proto, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this)
  })
  vi.spyOn(proto, 'muted', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return muted.has(this)
  })
  vi.spyOn(proto, 'muted', 'set').mockImplementation(function (
    this: HTMLMediaElement,
    value: boolean,
  ) {
    if (value) muted.add(this)
    else muted.delete(this)
    queueMicrotask(() => this.dispatchEvent(new Event('volumechange')))
  })
  vi.spyOn(proto, 'play').mockImplementation(function (this: HTMLMediaElement) {
    playing.add(this)
    this.dispatchEvent(new Event('play'))
    return Promise.resolve()
  })
  vi.spyOn(proto, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    playing.delete(this)
    this.dispatchEvent(new Event('pause'))
  })
  // happy-dom may match :focus-visible after a mouse click, so the tests say when it does.
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
    if (query === ':focus-visible') return keyboardFocus && this === document.activeElement
    return matches.call(this, query)
  })
})

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen')
})

function setup() {
  const user = userEvent.setup()
  const view = render(<VideoPlayer label="Waterfall" src="clip.webm" />)
  const video = view.container.querySelector('video')!
  const root = screen.getByRole('group', { name: 'Waterfall' })
  return { root, user, video }
}

function bigPlay() {
  return screen.getByRole('button', { name: 'Play' })
}

/** The clip starts with no click, as when the page or the browser starts it. */
function startByItself(video: HTMLVideoElement) {
  act(() => {
    playing.add(video)
    video.dispatchEvent(new Event('play'))
  })
}

function outsideButton() {
  const button = document.createElement('button')
  document.body.append(button)
  return button
}

describe('starting a video with the mouse', () => {
  it('puts focus on the player', async () => {
    const { root, user } = setup()
    await user.click(bigPlay())
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
    expect(document.activeElement).toBe(root)
  })

  it('has working keys right after the click', async () => {
    const requestFullscreen = vi.fn(function (this: HTMLElement) {
      return Promise.resolve()
    })
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    const { root, user, video } = setup()
    await user.click(bigPlay())

    await user.keyboard('k')
    expect(video.paused).toBe(true)
    await user.keyboard('m')
    expect(video.muted).toBe(true)
    await user.keyboard('f')
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    expect(requestFullscreen.mock.contexts[0]).toBe(root)

    const prevented: boolean[] = []
    const record = (event: KeyboardEvent) => prevented.push(event.defaultPrevented)
    document.addEventListener('keydown', record)
    await user.keyboard(' ')
    document.removeEventListener('keydown', record)
    expect(video.paused).toBe(false)
    expect(prevented).toEqual([true])
  })

  it('leaves focus on the page when the clip starts by itself', () => {
    const { video } = setup()
    startByItself(video)
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves focus on an outside button when the clip starts by itself', () => {
    const { video } = setup()
    const outside = outsideButton()
    outside.focus()
    startByItself(video)
    expect(document.activeElement).toBe(outside)
  })

  it('moves a keyboard start to the play/pause button', async () => {
    const { user } = setup()
    keyboardFocus = true
    bigPlay().focus()
    await user.keyboard('{Enter}')
    const pause = screen.getByRole('button', { name: 'Pause' })
    expect(pause.hasAttribute('data-play')).toBe(true)
    expect(document.activeElement).toBe(pause)
  })

  it('leaves focus where the reader moved it before the clip started', async () => {
    const { user, video } = setup()
    vi.mocked(video.play).mockImplementationOnce(() => Promise.resolve())
    const outside = outsideButton()
    await user.click(bigPlay())
    outside.focus()
    startByItself(video)
    expect(document.activeElement).toBe(outside)
  })

  it('does not take focus after a play that failed', async () => {
    const { user, video } = setup()
    vi.mocked(video.play).mockImplementationOnce(() =>
      Promise.reject(new DOMException('blocked', 'NotAllowedError')),
    )
    await user.click(bigPlay())
    act(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    })
    expect(document.activeElement).toBe(document.body)
    startByItself(video)
    expect(document.activeElement).toBe(document.body)
  })

  it('sends the keys to the player that was clicked', async () => {
    const user = userEvent.setup()
    render(
      <>
        <VideoPlayer label="First" src="one.webm" />
        <VideoPlayer label="Second" src="two.webm" />
      </>,
    )
    const first = screen.getByRole('group', { name: 'First' })
    const second = screen.getByRole('group', { name: 'Second' })
    await user.click(within(first).getByRole('button', { name: 'Play' }))
    await user.click(within(second).getByRole('button', { name: 'Play' }))
    expect(document.activeElement).toBe(second)
    await user.keyboard('k')
    expect(second.querySelector('video')!.paused).toBe(true)
    expect(first.querySelector('video')!.paused).toBe(false)
  })
})
