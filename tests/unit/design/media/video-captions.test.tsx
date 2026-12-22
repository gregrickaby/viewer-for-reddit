// @vitest-environment happy-dom

import { Activity, isValidElement } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CaptionBox, cueNodes } from '@/components/design/media/video-captions'
import { NARROW_WIDTH, VideoControls } from '@/components/design/media/video-controls'
import { VideoPlayer } from '@/components/design/media/video-player'

const URL_A = 'https://v.example/a/captions.vtt'
const URL_B = 'https://v.example/b/captions.vtt'

interface FakeCue {
  endTime: number
  getCueAsHTML: () => DocumentFragment
  startTime: number
  text: string
}

type FakeTrack = EventTarget & {
  activeCues: FakeCue[] | null
  cues: FakeCue[] | null
  kind: string
  mode: string
}

interface Fake {
  readyState: number
  track: FakeTrack
}

/** A video's `textTracks`: iterable, and it fires `change` when a track's mode changes. */
class FakeTextTracks extends EventTarget {
  items: FakeTrack[] = [];
  [Symbol.iterator]() {
    return this.items[Symbol.iterator]()
  }
}

const lists = new WeakMap<HTMLMediaElement, FakeTextTracks>()

function listOf(video: HTMLMediaElement): FakeTextTracks {
  let list = lists.get(video)
  if (!list) {
    list = new FakeTextTracks()
    lists.set(video, list)
  }
  return list
}

function newTrack(kind: string, mode: string): FakeTrack {
  return Object.assign(new EventTarget(), {
    activeCues: null as FakeCue[] | null,
    cues: null as FakeCue[] | null,
    kind,
    mode,
  })
}

/** A track the browser or hls.js added, such as a subtitle track that is showing. */
function addOther(video: HTMLVideoElement, kind: string, mode: string): FakeTrack {
  const track = newTrack(kind, mode)
  listOf(video).items.push(track)
  return track
}

function tracksChanged(video: HTMLVideoElement) {
  act(() => {
    listOf(video).dispatchEvent(new Event('change'))
  })
}

const fakes = new Map<HTMLTrackElement, Fake>()

function fakeOf(element: HTMLTrackElement): Fake {
  let fake = fakes.get(element)
  if (!fake) {
    const track = newTrack('captions', 'disabled')
    fake = { readyState: 0, track }
    fakes.set(element, fake)
    const video = element.closest('video')
    if (video) listOf(video).items.push(track)
  }
  return fake
}

/** A cue as the browser builds it: its HTML form is parsed, and entities are decoded. */
function cue(html: string, startTime = 0, endTime = 1): FakeCue {
  return {
    endTime,
    getCueAsHTML: () => {
      const template = document.createElement('template')
      template.innerHTML = html
      return template.content
    },
    startTime,
    text: html,
  }
}

function trackElements(): HTMLTrackElement[] {
  return [...document.querySelectorAll('track')]
}

/** The browser finished reading the file. */
function finish(element: HTMLTrackElement, cues: FakeCue[] | null) {
  const fake = fakeOf(element)
  fake.track.cues = cues
  fake.readyState = 2
  act(() => {
    element.dispatchEvent(new Event('load'))
  })
}

/** The file came back 403, or could not be read. */
function fail(element: HTMLTrackElement) {
  fakeOf(element).readyState = 3
  act(() => {
    element.dispatchEvent(new Event('error'))
  })
}

/** The cues showing change, as the browser reports while the clip plays or seeks. */
function show(element: HTMLTrackElement, active: FakeCue[]) {
  const { track } = fakeOf(element)
  track.activeCues = active
  act(() => {
    track.dispatchEvent(new Event('cuechange'))
  })
}

let width = 588

beforeEach(() => {
  fakes.clear()
  width = 588
  Object.defineProperty(HTMLTrackElement.prototype, 'track', {
    configurable: true,
    get(this: HTMLTrackElement) {
      return fakeOf(this).track
    },
  })
  Object.defineProperty(HTMLTrackElement.prototype, 'readyState', {
    configurable: true,
    get(this: HTMLTrackElement) {
      return fakeOf(this).readyState
    },
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'textTracks', {
    configurable: true,
    get(this: HTMLMediaElement) {
      return listOf(this)
    },
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({ bottom: 330, height: 330, left: 0, right: width, top: 0, width, x: 0, y: 0 }) as DOMRect,
  )
  const proto = HTMLMediaElement.prototype
  vi.spyOn(proto, 'play').mockImplementation(function (this: HTMLMediaElement) {
    this.dispatchEvent(new Event('play'))
    return Promise.resolve()
  })
  vi.spyOn(proto, 'pause').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLTrackElement.prototype, 'track')
  Reflect.deleteProperty(HTMLTrackElement.prototype, 'readyState')
  Reflect.deleteProperty(HTMLMediaElement.prototype, 'textTracks')
})

function setup(props: Partial<Parameters<typeof VideoPlayer>[0]> = {}) {
  const view = render(<VideoPlayer captions={URL_A} label="Waterfall" src="clip.webm" {...props} />)
  return { ...view, video: view.container.querySelector('video')! }
}

function start() {
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
}

/** Starts the clip and has the file arrive with these cues. */
function ready(cues: FakeCue[] = [cue('<u>Hello</u> there')]) {
  start()
  const [element] = trackElements()
  finish(element!, cues)
  return element!
}

const captionButton = () => screen.queryByRole('button', { name: 'Captions' })

describe('cueNodes', () => {
  function html(source: string) {
    return renderToStaticMarkup(<>{cueNodes(cue(source).getCueAsHTML())}</>)
  }

  it('keeps underline, bold and italic, and nothing else', () => {
    expect(html('<u>it&apos;s</u> <b>a</b> <i>day</i>')).toBe(
      '<u>it&#x27;s</u> <b>a</b> <i>day</i>',
    )
  })

  it('decodes entities once and escapes them on the way out', () => {
    expect(html('Tom &amp; Jerry &lt;b&gt;')).toBe('Tom &amp; Jerry &lt;b&gt;')
  })

  it('drops the tags it does not know and keeps their text', () => {
    expect(html('<c.yellow>one</c> <v Fred>two</v> <lang en>three</lang>')).toBe('one two three')
  })

  it('never renders markup the file did not mark as a cue tag', () => {
    expect(html('<img src=x onerror=alert(1)>safe<script>alert(1)</script>')).not.toMatch(
      /<img|<script|onerror/,
    )
  })

  it('drops timestamps and ruby annotations', () => {
    const fragment = document.createDocumentFragment()
    fragment.append('a', document.createComment('00:01.000'), 'b')
    const ruby = document.createElement('rt')
    ruby.textContent = 'ignored'
    fragment.append(ruby)
    expect(renderToStaticMarkup(<>{cueNodes(fragment)}</>)).toBe('ab')
  })

  it('nests the kept tags', () => {
    expect(html('<u><b>both</b></u>')).toBe('<u><b>both</b></u>')
  })
})

describe('cue keys', () => {
  it('gives every node of a cue its own key, though an unknown tag was flattened away', () => {
    const nodes = cueNodes(cue('<c>The <u>cat</u></c><u>sat</u>').getCueAsHTML())
    const keys = nodes.filter(isValidElement).map((node) => String(node.key))
    expect(keys).toHaveLength(2)
    expect(new Set(keys).size).toBe(2)
  })
})

describe('CaptionBox', () => {
  it('draws nothing without cues', () => {
    expect(renderToStaticMarkup(<CaptionBox lines={[]} />)).toBe('')
  })

  it('is not a live region, so nothing is read word by word', () => {
    const { container } = render(<CaptionBox lines={[['word']]} />)
    expect(container.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  })
})

describe('loading the file', () => {
  it('loads nothing before the clip starts', () => {
    setup()
    expect(trackElements()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Captions' })).toBeNull()
  })

  it('adds a hidden captions track on the first play, never one the browser draws', () => {
    const { video } = setup()
    start()
    const [element] = trackElements()
    expect(element?.getAttribute('kind')).toBe('captions')
    expect(element?.getAttribute('src')).toBe(URL_A)
    expect(fakeOf(element!).track.mode).toBe('hidden')
    expect(element?.hasAttribute('default')).toBe(false)
    expect(video.getAttribute('crossorigin')).toBe('anonymous')
  })

  it('asks for no cross-origin access when there are no captions', () => {
    const { video } = setup({ captions: undefined })
    start()
    expect(trackElements()).toHaveLength(0)
    expect(video.hasAttribute('crossorigin')).toBe(false)
  })

  it('shows the CC button once the cues are known, not before', () => {
    setup()
    start()
    expect(captionButton()).toBeNull()
    finish(trackElements()[0]!, [cue('Hello')])
    expect(captionButton()).toBeTruthy()
  })

  it('has no CC button, no menu row and no console error when the file is a 403', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { video } = setup({ onCaptionsChange: vi.fn() })
    start()
    fail(trackElements()[0]!)
    expect(captionButton()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    expect(screen.queryByRole('menuitem', { name: /Captions/ })).toBeNull()
    expect(errors).not.toHaveBeenCalled()
    // Playback still works.
    fireEvent.click(video)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
  })

  it('has no CC button for an unreadable or empty file', () => {
    setup()
    start()
    fail(trackElements()[0]!)
    expect(captionButton()).toBeNull()
    expect(document.querySelector('[data-captions]')).toBeNull()
  })

  it('has no CC button when the file has no cues, or the browser has none to report', () => {
    setup()
    start()
    finish(trackElements()[0]!, [])
    expect(captionButton()).toBeNull()
    finish(trackElements()[0]!, null)
    expect(captionButton()).toBeNull()
  })

  it('has no CC button when a cue change arrives for a file with no cues', () => {
    setup()
    start()
    const element = trackElements()[0]!
    fakeOf(element).track.cues = []
    show(element, [])
    expect(captionButton()).toBeNull()
  })

  it('reads a file that finished before the player was looking', () => {
    const proto = HTMLTrackElement.prototype
    Object.defineProperty(proto, 'readyState', { configurable: true, get: () => 2 })
    Object.defineProperty(proto, 'track', {
      configurable: true,
      get(this: HTMLTrackElement) {
        const fake = fakeOf(this)
        fake.track.cues = [cue('Hi')]
        return fake.track
      },
    })
    setup()
    start()
    expect(captionButton()).toBeTruthy()
  })

  it('does nothing, and warns of nothing, when the player goes while the file loads', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount, video } = setup()
    start()
    const element = trackElements()[0]!
    const removed = vi.spyOn(element, 'removeEventListener')
    const trackRemoved = vi.spyOn(fakeOf(element).track, 'removeEventListener')
    const videoRemoved = vi.spyOn(listOf(video), 'removeEventListener')
    const nativeRemoved = vi.spyOn(video, 'removeEventListener')
    unmount()
    expect(removed.mock.calls.map(([type]) => type).sort()).toEqual(['error', 'load'])
    expect(trackRemoved.mock.calls.map(([type]) => type)).toEqual(['cuechange'])
    expect(videoRemoved.mock.calls.map(([type]) => type)).toEqual(['change'])
    expect(nativeRemoved.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['webkitbeginfullscreen', 'webkitendfullscreen']),
    )
    finish(element, [cue('late')])
    fail(element)
    show(element, [cue('late')])
    expect(errors).not.toHaveBeenCalled()
  })

  it('forgets the old cues and button when the file changes, until the new one loads', () => {
    const { rerender } = setup()
    const first = ready([cue('<u>Old</u>')])
    show(first, [cue('Old words')])
    fireEvent.click(captionButton()!)
    expect(screen.getByText('Old words')).toBeTruthy()

    rerender(<VideoPlayer captions={URL_B} label="Waterfall" src="clip.webm" />)
    expect(screen.queryByText('Old words')).toBeNull()
    expect(captionButton()).toBeNull()
    const [second] = trackElements()
    expect(second).not.toBe(first)
    expect(second?.getAttribute('src')).toBe(URL_B)
    finish(second!, [cue('New')])
    expect(captionButton()).toBeTruthy()
    // The old file reporting late changes nothing.
    show(first, [cue('Old words')])
    expect(screen.queryByText('Old words')).toBeNull()
  })

  it('drops the captions when the file goes away', () => {
    const { rerender } = setup()
    ready()
    rerender(<VideoPlayer label="Waterfall" src="clip.webm" />)
    expect(captionButton()).toBeNull()
    expect(trackElements()).toHaveLength(0)
  })

  it("leaves the picture's own error handling alone when the file fails", () => {
    setup()
    start()
    const element = trackElements()[0]!
    fail(element)
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled()
  })
})

describe('the CC button', () => {
  it('sits between the time and the gear, and is named Captions', () => {
    setup()
    ready()
    const button = captionButton()!
    const names = [...button.closest('div')!.querySelectorAll('button, input')].map((element) =>
      element.getAttribute('aria-label'),
    )
    expect(names.indexOf('Captions')).toBe(names.indexOf('Seek') + 1)
    expect(names.indexOf('Settings')).toBe(names.indexOf('Captions') + 1)
  })

  it('turns captions on and off, tells its owner, and keeps its pressed state', () => {
    const onCaptionsChange = vi.fn()
    setup({ onCaptionsChange })
    ready()
    const button = captionButton()!
    expect(button.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(button)
    expect(onCaptionsChange).toHaveBeenLastCalledWith(true)
    expect(button.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button)
    expect(onCaptionsChange).toHaveBeenLastCalledWith(false)
    expect(button.getAttribute('aria-pressed')).toBe('false')
  })

  it('draws the filled glyph when on and the outline when off', () => {
    setup()
    ready()
    const button = captionButton()!
    const off = button.innerHTML
    fireEvent.click(button)
    expect(button.innerHTML).not.toBe(off)
  })
})

describe('the caption box', () => {
  it('shows nothing while captions are off, and the cues showing when on', () => {
    setup()
    const element = ready()
    show(element, [cue('<u>Hello</u> there')])
    expect(document.querySelector('[data-captions]')).toBeNull()
    fireEvent.click(captionButton()!)
    const box = document.querySelector<HTMLElement>('[data-captions]')!
    expect(box.textContent).toBe('Hello there')
    expect(box.querySelector('u')?.textContent).toBe('Hello')
  })

  it('starts on when the owner remembered it, as soon as the file arrives', () => {
    const onCaptionsChange = vi.fn()
    setup({ initialCaptions: true, onCaptionsChange })
    start()
    const element = trackElements()[0]!
    expect(document.querySelector('[data-captions]')).toBeNull()
    finish(element, [cue('Hi')])
    show(element, [cue('Hi')])
    expect(document.querySelector('[data-captions]')?.textContent).toBe('Hi')
    expect(captionButton()?.getAttribute('aria-pressed')).toBe('true')
    // Starting on is not a change.
    expect(onCaptionsChange).not.toHaveBeenCalled()
  })

  it('follows the cue changes: seeks, loops and replays all come as new active cues', () => {
    setup({ initialCaptions: true })
    const element = ready()
    show(element, [cue('one')])
    expect(document.querySelector('[data-captions]')?.textContent).toBe('one')
    show(element, [])
    expect(document.querySelector('[data-captions]')).toBeNull()
    show(element, [cue('two')])
    expect(document.querySelector('[data-captions]')?.textContent).toBe('two')
  })

  it('stacks overlapping cues in order, one box each', () => {
    setup({ initialCaptions: true })
    const element = ready()
    show(element, [cue('first'), cue('second')])
    const cues = [...document.querySelectorAll('[data-captions] p')].map((p) => p.textContent)
    expect(cues).toEqual(['first', 'second'])
  })

  it('shows a cue that has no end', () => {
    setup({ initialCaptions: true })
    const element = ready()
    show(element, [cue('goes on', 2, Infinity)])
    expect(document.querySelector('[data-captions]')?.textContent).toBe('goes on')
  })

  it('renders entities as text and ignores unknown tags in a cue', () => {
    setup({ initialCaptions: true })
    const element = ready()
    show(element, [cue('Tom &amp; <c.loud>Jerry</c> <img src=x>')])
    const box = document.querySelector<HTMLElement>('[data-captions]')!
    expect(box.textContent).toBe('Tom & Jerry ')
    expect(box.querySelector('img, c')).toBeNull()
  })

  it('stays in place when the controls fade and come back', () => {
    setup({ initialCaptions: true })
    const element = ready()
    show(element, [cue('here')])
    const box = document.querySelector('[data-captions]')!
    const parent = box.parentElement
    fireEvent.pointerMove(parent!, { pointerType: 'mouse' })
    expect(document.querySelector('[data-captions]')).toBe(box)
  })
})

describe('while the settings menu is open', () => {
  it('hides the caption box at any width, and brings it back when the menu closes', () => {
    for (const wide of [588, 300]) {
      width = wide
      const { unmount } = setup({ initialCaptions: true })
      const element = ready()
      show(element, [cue('Hello there')])
      expect(document.querySelector('[data-captions]')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
      expect(document.querySelector('[data-captions]')).toBeNull()
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.queryByRole('menu')).toBeNull()
      expect(document.querySelector('[data-captions]')?.textContent).toBe('Hello there')
      unmount()
    }
  })

  it('keeps the choice shown on the button while the box is away', () => {
    setup({ initialCaptions: true })
    ready()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    expect(captionButton()?.getAttribute('aria-pressed')).toBe('true')
  })
})

describe('on a narrow player', () => {
  async function open() {
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    return screen.findByRole('menu')
  }

  it('has the Captions row in the menu and no CC button', async () => {
    width = NARROW_WIDTH
    const onCaptionsChange = vi.fn()
    setup({ onCaptionsChange })
    ready()
    expect(captionButton()).toBeNull()
    const menu = await open()
    const row = within(menu).getByRole('menuitem', { name: /Captions/ })
    expect(row.textContent).toContain('Off')
    fireEvent.click(row)
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'On' }))
    expect(onCaptionsChange).toHaveBeenLastCalledWith(true)
  })

  it('puts the row between video quality and playback speed', async () => {
    width = 390
    setup({ onQualityChange: vi.fn(), qualities: ['480p', '1080p'] })
    ready()
    const menu = await open()
    const names = within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
    const quality = names.findIndex((name) => /Video quality/.test(name ?? ''))
    const captions = names.findIndex((name) => /Captions/.test(name ?? ''))
    const speed = names.findIndex((name) => /Playback speed/.test(name ?? ''))
    expect(quality).toBeGreaterThan(-1)
    expect(captions).toBe(quality + 1)
    expect(speed).toBe(captions + 1)
  })

  it('shows the button on a wide player and the row never beside it', async () => {
    width = NARROW_WIDTH + 1
    setup()
    ready()
    expect(captionButton()).toBeTruthy()
    const menu = await open()
    expect(within(menu).queryByRole('menuitem', { name: /Captions/ })).toBeNull()
  })

  it('swaps one for the other when the player is resized', () => {
    let notify: () => void = () => {}
    const disconnect = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback
        }
        disconnect = disconnect
        observe() {}
      },
    )
    try {
      const { unmount } = setup()
      ready()
      expect(captionButton()).toBeTruthy()
      width = 300
      act(() => notify())
      expect(captionButton()).toBeNull()
      width = 600
      act(() => notify())
      expect(captionButton()).toBeTruthy()
      expect(disconnect).not.toHaveBeenCalled()
      unmount()
      expect(disconnect).toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('moves focus to the gear when the CC button had it and the player turns narrow', () => {
    let notify: () => void = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          notify = callback
        }
        disconnect() {}
        observe() {}
      },
    )
    try {
      setup()
      ready()
      captionButton()!.focus()
      expect(document.activeElement).toBe(captionButton())
      width = 300
      act(() => notify())
      expect(captionButton()).toBeNull()
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Settings' }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('moves focus to the gear when the captions go away under the focused CC button', () => {
    const { rerender } = setup()
    ready()
    captionButton()!.focus()
    rerender(<VideoPlayer label="Waterfall" src="clip.webm" />)
    expect(captionButton()).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Settings' }))
  })

  it('does not take focus on show after a hide dropped the focused CC button', () => {
    const player = (mode: 'hidden' | 'visible') => (
      <Activity mode={mode}>
        <VideoPlayer captions={URL_A} label="Waterfall" src="clip.webm" />
      </Activity>
    )
    const { rerender } = render(player('visible'))
    ready()
    captionButton()!.focus()
    rerender(player('hidden'))
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    rerender(player('visible'))
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves focus alone when the CC button did not have it', () => {
    const { rerender } = setup()
    ready()
    const other = screen.getByRole('button', { name: 'Enter fullscreen' })
    other.focus()
    rerender(<VideoPlayer label="Waterfall" src="clip.webm" />)
    expect(document.activeElement).toBe(other)
  })

  it('offers the gear for captions alone', () => {
    width = 300
    render(
      <VideoControls
        bigPlay={false}
        captions={false}
        currentTime={0}
        duration={10}
        fullscreen={false}
        idle={false}
        muted={false}
        onCaptionsChange={vi.fn()}
        onFullscreenToggle={vi.fn()}
        onMuteToggle={vi.fn()}
        onPlayToggle={vi.fn()}
        onSeek={vi.fn()}
        onVolumeChange={vi.fn()}
        status="paused"
        volume={1}
        volumeOpen={false}
      />,
    )
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy()
    expect(captionButton()).toBeNull()
  })
})

describe('the controls without captions props', () => {
  it('have no CC button and no gear for captions', () => {
    render(
      <VideoControls
        bigPlay={false}
        currentTime={0}
        duration={10}
        fullscreen={false}
        idle={false}
        muted={false}
        onFullscreenToggle={vi.fn()}
        onMuteToggle={vi.fn()}
        onPlayToggle={vi.fn()}
        onSeek={vi.fn()}
        onVolumeChange={vi.fn()}
        status="paused"
        volume={1}
        volumeOpen={false}
      />,
    )
    expect(captionButton()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull()
  })
})

describe('the track the browser might show', () => {
  it('shows ours again as hidden when the browser turns it on, so only one box is drawn', () => {
    const { video } = setup()
    const element = ready()
    fakeOf(element).track.mode = 'showing'
    tracksChanged(video)
    expect(fakeOf(element).track.mode).toBe('hidden')
  })

  it('hides a subtitle or caption track another source turned on, and leaves metadata alone', () => {
    const { video } = setup()
    const hls = addOther(video, 'subtitles', 'showing')
    const meta = addOther(video, 'metadata', 'showing')
    const element = ready()
    expect(hls.mode).toBe('hidden')
    const later = addOther(video, 'captions', 'showing')
    tracksChanged(video)
    expect(later.mode).toBe('hidden')
    expect(meta.mode).toBe('showing')
    expect(fakeOf(element).track.mode).toBe('hidden')
  })

  it('leaves other tracks alone when the player has no captions of its own', () => {
    const { video } = setup({ captions: undefined })
    const other = addOther(video, 'subtitles', 'showing')
    start()
    tracksChanged(video)
    expect(other.mode).toBe('showing')
  })
})

describe('the video-only fullscreen of an older iPhone', () => {
  function native(video: HTMLVideoElement, type: 'begin' | 'end') {
    act(() => {
      video.dispatchEvent(new Event(`webkit${type}fullscreen`))
    })
  }

  it('lets the browser draw our track while captions are on, and hides it after', () => {
    const { video } = setup({ initialCaptions: true })
    const element = ready()
    native(video, 'begin')
    expect(fakeOf(element).track.mode).toBe('showing')
    // The browser's own change event is not a reason to hide it here.
    tracksChanged(video)
    expect(fakeOf(element).track.mode).toBe('showing')
    native(video, 'end')
    expect(fakeOf(element).track.mode).toBe('hidden')
  })

  it('draws nothing in native fullscreen while captions are off', () => {
    const { video } = setup()
    const element = ready()
    native(video, 'begin')
    expect(fakeOf(element).track.mode).toBe('hidden')
    native(video, 'end')
    expect(fakeOf(element).track.mode).toBe('hidden')
  })

  it('follows a choice made in the system menu when fullscreen ends', () => {
    const onCaptionsChange = vi.fn()
    const { video } = setup({ onCaptionsChange })
    const element = ready()
    native(video, 'begin')
    fakeOf(element).track.mode = 'showing'
    native(video, 'end')
    expect(onCaptionsChange).toHaveBeenLastCalledWith(true)
    expect(captionButton()?.getAttribute('aria-pressed')).toBe('true')
    expect(fakeOf(element).track.mode).toBe('hidden')

    native(video, 'begin')
    fakeOf(element).track.mode = 'disabled'
    native(video, 'end')
    expect(onCaptionsChange).toHaveBeenLastCalledWith(false)
    expect(captionButton()?.getAttribute('aria-pressed')).toBe('false')
  })

  it('keeps showing the track when the file changes during native fullscreen, and reports nothing', () => {
    const onCaptionsChange = vi.fn()
    const { rerender, video } = setup({ initialCaptions: true, onCaptionsChange })
    ready()
    native(video, 'begin')
    Object.defineProperty(video, 'webkitDisplayingFullscreen', { configurable: true, value: true })
    rerender(
      <VideoPlayer
        captions={URL_B}
        initialCaptions
        label="Waterfall"
        onCaptionsChange={onCaptionsChange}
        src="clip.webm"
      />,
    )
    const next = trackElements()[0]!
    expect(fakeOf(next).track.mode).toBe('showing')
    native(video, 'end')
    expect(onCaptionsChange).not.toHaveBeenCalled()
    expect(fakeOf(next).track.mode).toBe('hidden')
  })

  it('does not report a choice it did not get', () => {
    const onCaptionsChange = vi.fn()
    const { video } = setup({ initialCaptions: true, onCaptionsChange })
    ready()
    native(video, 'begin')
    native(video, 'end')
    expect(onCaptionsChange).not.toHaveBeenCalled()
  })
})

describe('cross-origin access', () => {
  it('is decided with the source: captions that arrive later never touch a loaded video', () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    const { rerender, video } = setup({ captions: undefined })
    start()
    rerender(<VideoPlayer captions={URL_A} label="Waterfall" src="clip.webm" />)
    expect(video.hasAttribute('crossorigin')).toBe(false)
    expect(load).not.toHaveBeenCalled()
  })

  it('is decided again for a new source', () => {
    const { rerender, video } = setup({ captions: undefined })
    rerender(<VideoPlayer captions={URL_A} label="Waterfall" src="other.webm" />)
    expect(video.getAttribute('crossorigin')).toBe('anonymous')
  })

  it('is kept when the captions go away under a loaded source', () => {
    const { rerender, video } = setup()
    rerender(<VideoPlayer label="Waterfall" src="clip.webm" />)
    expect(video.getAttribute('crossorigin')).toBe('anonymous')
  })
})

describe('going back to an earlier file', () => {
  it('starts from nothing, not from what the first visit left', () => {
    const { rerender } = setup({ initialCaptions: true })
    const first = ready()
    show(first, [cue('old words')])
    expect(screen.getByText('old words')).toBeTruthy()
    rerender(<VideoPlayer captions={URL_B} initialCaptions label="Waterfall" src="clip.webm" />)
    rerender(<VideoPlayer captions={URL_A} initialCaptions label="Waterfall" src="clip.webm" />)
    expect(screen.queryByText('old words')).toBeNull()
    expect(captionButton()).toBeNull()
    finish(trackElements()[0]!, [cue('again')])
    expect(captionButton()).toBeTruthy()
  })
})

describe('the C key', () => {
  it('turns captions on and off like the CC button, and not while held', () => {
    const onCaptionsChange = vi.fn()
    setup({ onCaptionsChange })
    ready()
    const group = document.querySelector('[role="group"]')!
    expect(fireEvent.keyDown(group, { key: 'c' })).toBe(false)
    expect(onCaptionsChange).toHaveBeenLastCalledWith(true)
    expect(captionButton()!.getAttribute('aria-pressed')).toBe('true')
    fireEvent.keyDown(group, { key: 'c', repeat: true })
    expect(onCaptionsChange).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(group, { key: 'C' })
    expect(onCaptionsChange).toHaveBeenLastCalledWith(false)
  })

  it('names the CC button for it', () => {
    setup()
    ready()
    expect(captionButton()!.getAttribute('aria-keyshortcuts')).toBe('C')
  })

  it('does nothing before the file has captions to show', () => {
    const onCaptionsChange = vi.fn()
    setup({ onCaptionsChange })
    start()
    const group = document.querySelector('[role="group"]')!
    expect(fireEvent.keyDown(group, { key: 'c' })).toBe(true)
    expect(onCaptionsChange).not.toHaveBeenCalled()
  })

  it('takes the caption box away while the error message covers the player', () => {
    setup({ initialCaptions: true })
    const element = ready()
    show(element, [cue('Hello')])
    expect(document.querySelector('[data-captions]')).not.toBeNull()
    const video = document.querySelector('video')!
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(document.querySelector('[data-captions]')).toBeNull()
    expect(screen.getByRole('alert')).toBeTruthy()
  })
})
