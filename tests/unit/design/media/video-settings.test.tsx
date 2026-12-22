// @vitest-environment happy-dom

import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  formatSpeed,
  MENU_INSET,
  MENU_WIDTH,
  placeMenu,
  sortQualities,
  SPEEDS,
  VideoSettings,
} from '@/components/design/media/video-settings'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('formatSpeed', () => {
  it('writes a speed with an x', () => {
    expect(SPEEDS.map(formatSpeed)).toEqual(['0.5x', '1x', '1.5x', '2x'])
  })
})

describe('sortQualities', () => {
  it('puts the highest first and drops repeats', () => {
    expect(sortQualities(['360p', '1080p', '720p', '720p', '144p'])).toEqual([
      '1080p',
      '720p',
      '360p',
      '144p',
    ])
  })

  it('keeps labels without a number, last and in order', () => {
    expect(sortQualities(['hd', '480p', 'sd', '1080p'])).toEqual(['1080p', '480p', 'hd', 'sd'])
  })

  it('has nothing to sort when the stream offers nothing', () => {
    expect(sortQualities([])).toEqual([])
  })
})

describe('placeMenu', () => {
  const player = { left: 100, right: 778, top: 50 }

  it('centers the menu on the gear', () => {
    // Gear 42 wide at 500: its center is 521, the menu's left edge 417, 83 before the gear.
    expect(placeMenu(player, { left: 500, top: 400, width: 42 })).toEqual({
      bottom: 42,
      left: -83,
      maxHeight: 400 - 50,
      width: MENU_WIDTH,
    })
  })

  it('keeps the menu off the right edge', () => {
    const { left, width } = placeMenu(player, { left: 730, top: 400, width: 42 })
    expect(730 + left + width).toBe(778 - MENU_INSET)
  })

  it('keeps the menu off the left edge', () => {
    const { left } = placeMenu(player, { left: 104, top: 400, width: 42 })
    expect(104 + left).toBe(100 + MENU_INSET)
  })

  it('shrinks to fit a player narrower than the menu', () => {
    const narrow = { left: 0, right: 150, top: 0 }
    const { left, width } = placeMenu(narrow, { left: 100, top: 100, width: 42 })
    expect(width).toBe(150 - MENU_INSET * 2)
    expect(100 + left).toBe(MENU_INSET)
  })

  it('lets the menu use the height up to the top edge of the player', () => {
    expect(placeMenu(player, { left: 500, top: 400, width: 42 }, 100)).toMatchObject({
      bottom: 42,
      maxHeight: 350,
    })
  })

  it('sinks the menu a few pixels into the gear box when the list is just too tall', () => {
    // 155 above the gear, 158 of list: it drops 3px, over the gear box's empty top.
    expect(
      placeMenu({ left: 0, right: 358, top: 0 }, { left: 250, top: 155, width: 42 }, 158),
    ).toMatchObject({
      bottom: 39,
      maxHeight: 158,
    })
  })

  it('sinks no more than the gear box has to spare, and then scrolls', () => {
    expect(
      placeMenu({ left: 0, right: 358, top: 0 }, { left: 250, top: 100, width: 42 }, 300),
    ).toMatchObject({
      bottom: 36,
      maxHeight: 106,
    })
  })

  it('has no width in a player with no room, and no height with no room above the gear', () => {
    const none = placeMenu({ left: 0, right: 6, top: 0 }, { left: 0, top: 0, width: 42 })
    expect(none.width).toBe(0)
    expect(none.maxHeight).toBe(0)
  })
})

interface HarnessProps {
  onDismiss?: (event: PointerEvent) => void
  onOpenChange?: (open: boolean) => void
  onQualityChange?: (quality: string | null) => void
  onSpeedChange?: (speed: number) => void
  qualities?: readonly string[]
  quality?: string | null
  speed?: number
  startOpen?: boolean
  withSpeed?: boolean
}

function Harness({
  onDismiss,
  onOpenChange,
  onQualityChange,
  onSpeedChange,
  qualities,
  quality,
  speed,
  startOpen = false,
  withSpeed = true,
}: HarnessProps) {
  const [open, setOpen] = useState(startOpen)
  return (
    <div data-controls>
      <VideoSettings
        onDismiss={onDismiss}
        onOpenChange={(next) => {
          onOpenChange?.(next)
          setOpen(next)
        }}
        onQualityChange={onQualityChange}
        onSpeedChange={withSpeed ? (onSpeedChange ?? (() => {})) : undefined}
        open={open}
        qualities={qualities}
        quality={quality}
        speed={speed}
      />
      <button type="button">Outside</button>
      <p data-picture>Picture</p>
    </div>
  )
}

function gear() {
  return screen.getByRole('button', { name: 'Settings' })
}

function openMenu() {
  fireEvent.click(gear(), { detail: 1 })
}

describe('the gear', () => {
  it('shows only when the menu has a row', () => {
    render(<Harness withSpeed={false} />)
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull()
    cleanup()
    render(<Harness qualities={[]} withSpeed={false} />)
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull()
  })

  it('shows for speed alone', () => {
    render(<Harness />)
    openMenu()
    expect(screen.getAllByRole('menuitem')).toHaveLength(1)
    expect(screen.getByRole('menuitem', { name: /Playback speed/ })).toBeTruthy()
  })

  it('shows for qualities alone', () => {
    render(<Harness onQualityChange={() => {}} qualities={['720p']} withSpeed={false} />)
    openMenu()
    expect(screen.getByRole('menuitem', { name: /Video quality/ })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /Playback speed/ })).toBeNull()
  })

  it('has no quality row without a callback to hear the choice', () => {
    render(<Harness qualities={['720p']} />)
    openMenu()
    expect(screen.queryByRole('menuitem', { name: /Video quality/ })).toBeNull()
  })

  it('opens and closes from the gear and says so', () => {
    const onOpenChange = vi.fn()
    render(<Harness onOpenChange={onOpenChange} />)
    expect(gear().getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('menu')).toBeNull()
    openMenu()
    expect(gear().getAttribute('aria-expanded')).toBe('true')
    expect(gear().getAttribute('aria-controls')).toBe(screen.getByRole('menu').id)
    openMenu()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(onOpenChange.mock.calls).toEqual([[true], [false]])
  })

  it('does not move focus into the menu on a pointer click', () => {
    render(<Harness />)
    gear().focus()
    openMenu()
    expect(document.activeElement).toBe(gear())
  })

  it('moves focus to the first row when the keyboard opens it', () => {
    render(<Harness />)
    fireEvent.click(gear(), { detail: 0 })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Playback speed/ }))
  })

  it('opens on ArrowDown at the first row and on ArrowUp at the last', () => {
    render(<Harness onQualityChange={() => {}} qualities={['720p']} />)
    fireEvent.keyDown(gear(), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Playback speed/ }))
    gear().focus()
    fireEvent.keyDown(gear(), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Video quality/ }))
    gear().focus()
    fireEvent.keyDown(gear(), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Playback speed/ }))
    fireEvent.keyDown(gear(), { key: 'a' })
    expect(screen.getByRole('menu')).toBeTruthy()
  })
})

describe('the main list', () => {
  it('lists Video quality, then Playback speed, with their values', () => {
    render(
      <Harness
        onQualityChange={() => {}}
        qualities={['360p', '720p']}
        quality="720p"
        speed={1.5}
      />,
    )
    openMenu()
    const rows = screen.getAllByRole('menuitem')
    expect(rows.map((row) => row.textContent)).toEqual(['Video quality720p', 'Playback speed1.5x'])
    expect(screen.getByRole('menu').getAttribute('aria-label')).toBe('Settings')
  })

  it('shows Auto for a quality the stream no longer offers', () => {
    render(<Harness onQualityChange={() => {}} qualities={['360p']} quality="1080p" />)
    openMenu()
    expect(screen.getByRole('menuitem', { name: /Video quality/ }).textContent).toContain('Auto')
  })

  it('offers a single quality next to Auto', () => {
    render(<Harness onQualityChange={() => {}} qualities={['480p']} />)
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Video quality/ }))
    expect(screen.getAllByRole('menuitemradio').map((row) => row.textContent)).toEqual([
      'Auto',
      '480p',
    ])
  })
})

describe('the submenus', () => {
  it('lists the speeds with the current one checked, under a back row and a divider', () => {
    render(<Harness speed={1.5} />)
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
    expect(screen.getByRole('menu').getAttribute('aria-label')).toBe('Playback speed')
    expect(screen.getByRole('menuitem', { name: 'Playback speed' })).toBeTruthy()
    const options = screen.getAllByRole('menuitemradio')
    expect(options.map((option) => option.textContent)).toEqual(['0.5x', '1x', '1.5x', '2x'])
    expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ])
    expect(screen.getByRole('separator', { hidden: true })).toBeTruthy()
    expect(document.activeElement).toBe(options[2])
  })

  it('applies a speed and closes the menu, returning focus to the gear', () => {
    const onSpeedChange = vi.fn()
    render(<Harness onSpeedChange={onSpeedChange} />)
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '2x' }))
    expect(onSpeedChange).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(gear())
  })

  it('lists Auto first, then the qualities, highest first, and applies one', () => {
    const onQualityChange = vi.fn()
    render(
      <Harness
        onQualityChange={onQualityChange}
        qualities={['240p', '1080p', '480p']}
        quality="480p"
      />,
    )
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Video quality/ }))
    const options = screen.getAllByRole('menuitemradio')
    expect(options.map((option) => option.textContent)).toEqual(['Auto', '1080p', '480p', '240p'])
    expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ])
    fireEvent.click(options[1]!)
    expect(onQualityChange).toHaveBeenCalledWith('1080p')
  })

  it('checks Auto when nothing is chosen, and reports Auto as null', () => {
    const onQualityChange = vi.fn()
    render(<Harness onQualityChange={onQualityChange} qualities={['720p']} quality="1080p" />)
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Video quality/ }))
    expect(screen.getByRole('menuitemradio', { name: 'Auto' }).getAttribute('aria-checked')).toBe(
      'true',
    )
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Auto' }))
    expect(onQualityChange).toHaveBeenCalledWith(null)
  })

  it('goes back to the main list with focus on the row it came from', () => {
    render(<Harness onQualityChange={() => {}} qualities={['720p']} />)
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Playback speed' }))
    expect(screen.getByRole('menu').getAttribute('aria-label')).toBe('Settings')
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Playback speed/ }))
  })
})

describe('the keyboard', () => {
  it('keeps every row out of the Tab order, so the arrows move and Tab leaves', () => {
    render(<Harness onQualityChange={() => {}} qualities={['720p']} />)
    openMenu()
    for (const row of screen.getAllByRole('menuitem'))
      expect(row.getAttribute('tabindex')).toBe('-1')
    fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
    for (const row of [
      ...screen.getAllByRole('menuitem'),
      ...screen.getAllByRole('menuitemradio'),
    ]) {
      expect(row.getAttribute('tabindex')).toBe('-1')
    }
  })

  it('hands Tab to the gear, so the page goes on from there and the menu closes', () => {
    render(<Harness />)
    fireEvent.click(gear(), { detail: 0 })
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Tab' })
    act(() => {
      document.activeElement!.dispatchEvent(event)
    })
    expect(document.activeElement).toBe(gear())
    expect(event.defaultPrevented).toBe(false)
    act(() => screen.getByRole('button', { name: 'Outside' }).focus())
    expect(screen.queryByRole('menu')).toBeNull()
  })

  function enter() {
    render(<Harness onQualityChange={() => {}} qualities={['720p']} />)
    fireEvent.click(gear(), { detail: 0 })
  }

  it('moves with the arrow keys, wrapping, and with Home and End', () => {
    enter()
    const quality = screen.getByRole('menuitem', { name: /Video quality/ })
    const speed = screen.getByRole('menuitem', { name: /Playback speed/ })
    const menu = screen.getByRole('menu')
    expect(document.activeElement).toBe(quality)
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(speed)
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(quality)
    fireEvent.keyDown(menu, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(speed)
    fireEvent.keyDown(menu, { key: 'Home' })
    expect(document.activeElement).toBe(quality)
    fireEvent.keyDown(menu, { key: 'End' })
    expect(document.activeElement).toBe(speed)
    fireEvent.keyDown(menu, { key: 'x' })
    expect(document.activeElement).toBe(speed)
  })

  it('goes up from the gear into the last row when nothing in the menu has focus', () => {
    enter()
    gear().focus()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Playback speed/ }))
  })

  it('enters a submenu with ArrowRight and leaves it with ArrowLeft', () => {
    enter()
    const menu = screen.getByRole('menu')
    fireEvent.keyDown(menu, { key: 'ArrowRight' })
    expect(menu.getAttribute('aria-label')).toBe('Video quality')
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Auto' }))
    fireEvent.keyDown(menu, { key: 'ArrowRight' })
    expect(menu.getAttribute('aria-label')).toBe('Video quality')
    fireEvent.keyDown(menu, { key: 'ArrowLeft' })
    expect(menu.getAttribute('aria-label')).toBe('Settings')
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Video quality/ }))
    fireEvent.keyDown(menu, { key: 'ArrowLeft' })
    expect(menu.getAttribute('aria-label')).toBe('Settings')
  })

  it('ignores ArrowRight when focus is on no row', () => {
    enter()
    gear().focus()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowRight' })
    expect(screen.getByRole('menu').getAttribute('aria-label')).toBe('Settings')
  })

  it('closes on Escape, returns focus to the gear and keeps the key from everything else', () => {
    enter()
    fireEvent.keyDown(screen.getByRole('menuitem', { name: /Video quality/ }), {
      key: 'ArrowRight',
    })
    const behind = vi.fn()
    document.addEventListener('keydown', behind)
    window.addEventListener('keydown', behind)
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })
    act(() => {
      document.activeElement!.dispatchEvent(event)
    })
    document.removeEventListener('keydown', behind)
    window.removeEventListener('keydown', behind)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(gear())
    expect(event.defaultPrevented).toBe(true)
    expect(behind).not.toHaveBeenCalled()
  })

  it('leaves other keys alone', () => {
    enter()
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'k' })
    act(() => {
      document.activeElement!.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(false)
    expect(screen.getByRole('menu')).toBeTruthy()
  })

  it('closes when focus leaves the menu', () => {
    enter()
    act(() => screen.getByRole('button', { name: 'Outside' }).focus())
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('stays open when focus moves between its own parts', () => {
    enter()
    act(() => gear().focus())
    expect(screen.getByRole('menu')).toBeTruthy()
  })
})

describe('light dismiss', () => {
  it('closes on a press outside, tells its owner what was pressed, and leaves the click alone', () => {
    const onDismiss = vi.fn()
    render(<Harness onDismiss={onDismiss} />)
    openMenu()
    const picture = document.querySelector<HTMLElement>('[data-picture]')!
    const reached = vi.fn()
    picture.addEventListener('click', reached)
    fireEvent.pointerDown(picture)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(onDismiss.mock.calls[0]![0].target).toBe(picture)
    fireEvent.click(picture)
    expect(reached).toHaveBeenCalledTimes(1)
  })

  it('does not hold back any click after an outside press, however late', () => {
    vi.useFakeTimers()
    render(<Harness />)
    openMenu()
    const outside = screen.getByRole('button', { name: 'Outside' })
    const reached = vi.fn()
    document.addEventListener('click', reached)
    fireEvent.pointerDown(document.querySelector('[data-picture]')!)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    fireEvent.click(outside)
    fireEvent.click(outside)
    document.removeEventListener('click', reached)
    expect(reached).toHaveBeenCalledTimes(2)
  })

  it('lets a click on another button through', () => {
    render(<Harness />)
    openMenu()
    const outside = screen.getByRole('button', { name: 'Outside' })
    const reached = vi.fn()
    outside.addEventListener('click', reached)
    fireEvent.pointerDown(outside)
    fireEvent.click(outside)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(reached).toHaveBeenCalledTimes(1)
  })

  it('stays open when focus lands on a box that holds the player', () => {
    render(
      <div data-box tabIndex={-1}>
        <Harness />
      </div>,
    )
    openMenu()
    act(() => document.querySelector<HTMLElement>('[data-box]')!.focus())
    expect(screen.getByRole('menu')).toBeTruthy()
    act(() => screen.getByRole('button', { name: 'Outside' }).focus())
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('ignores a press inside the menu', () => {
    render(<Harness />)
    openMenu()
    fireEvent.pointerDown(screen.getByRole('menu'))
    expect(screen.getByRole('menu')).toBeTruthy()
  })

  it('ignores a press that has no element, such as one on the document', () => {
    render(<Harness />)
    openMenu()
    act(() => {
      document.dispatchEvent(new Event('pointerdown'))
    })
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('stops listening once it is closed or gone', () => {
    const onOpenChange = vi.fn()
    const { unmount } = render(<Harness onOpenChange={onOpenChange} startOpen />)
    unmount()
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })
    document.dispatchEvent(event)
    document.dispatchEvent(new Event('pointerdown'))
    expect(event.defaultPrevented).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})

describe('placement in the player', () => {
  const observers: { callback: () => void; disconnect: ReturnType<typeof vi.fn> }[] = []

  class FakeResizeObserver {
    disconnect = vi.fn()
    constructor(callback: () => void) {
      observers.push({ callback, disconnect: this.disconnect })
    }
    observe() {}
  }

  function boxAt(left: number, top: number, width: number, height: number) {
    return () =>
      ({ bottom: top + height, height, left, right: left + width, top, width }) as DOMRect
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    observers.length = 0
  })

  it('keeps the menu inside the player, and follows the player when it resizes', () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    render(<Harness startOpen />)
    const player = document.querySelector<HTMLElement>('[data-controls]')!
    player.getBoundingClientRect = boxAt(0, 0, 300, 200)
    // The scaled gear is not what the menu hangs off: the unscaled box around it is.
    gear().getBoundingClientRect = boxAt(240, 140, 62, 62)
    gear().parentElement!.getBoundingClientRect = boxAt(250, 150, 42, 42)
    const menu = screen.getByRole('menu')
    act(() => observers[0]!.callback())
    // 300 wide leaves 292 for a 208 menu; the gear's center is 271, so it is pushed back to 88.
    expect(menu.style.getPropertyValue('--menu-width')).toBe('208px')
    expect(menu.style.getPropertyValue('--menu-left')).toBe(`${300 - MENU_INSET - 208 - 250}px`)
    expect(menu.style.getPropertyValue('--menu-max-height')).toBe('150px')
    expect(menu.style.getPropertyValue('--menu-bottom')).toBe('42px')
    player.getBoundingClientRect = boxAt(0, 0, 120, 200)
    act(() => observers[0]!.callback())
    expect(menu.style.getPropertyValue('--menu-width')).toBe('112px')
    cleanup()
    expect(observers[0]!.disconnect).toHaveBeenCalled()
  })

  it('still places the menu where the browser cannot watch the size', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    render(<Harness startOpen />)
    expect(screen.getByRole('menu').style.getPropertyValue('--menu-width')).not.toBe('')
  })
})

describe('captions row', () => {
  const base = { onOpenChange: vi.fn(), onSpeedChange: vi.fn(), open: true }
  const rows = { onQualityChange: vi.fn(), qualities: ['720p'] }

  it('goes back to the main list, with focus on its first row, when the row goes while its choices are open', () => {
    const { rerender } = render(
      <VideoSettings {...base} captions={false} onCaptionsChange={vi.fn()} />,
    )
    fireEvent.click(screen.getByRole('menuitem', { name: /Captions/ }))
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'Off' }))
    rerender(<VideoSettings {...base} />)
    const first = screen.getAllByRole('menuitem')[0]
    expect(screen.getByRole('menu', { name: 'Settings' })).toBeTruthy()
    expect(first?.textContent).toContain('Playback speed')
    expect(document.activeElement).toBe(first)
  })

  it('does not jump into the Captions list when the row comes back', () => {
    const { rerender } = render(
      <VideoSettings {...base} captions={false} onCaptionsChange={vi.fn()} />,
    )
    fireEvent.click(screen.getByRole('menuitem', { name: /Captions/ }))
    rerender(<VideoSettings {...base} />)
    rerender(<VideoSettings {...base} captions={false} onCaptionsChange={vi.fn()} />)
    expect(screen.getByRole('menu', { name: 'Settings' })).toBeTruthy()
    expect(screen.queryByRole('menuitemradio')).toBeNull()
    expect(screen.getByRole('menuitem', { name: /Captions/ })).toBeTruthy()
  })

  it('leaves focus on the gear when the row goes and focus was never in the list', () => {
    const { rerender } = render(
      <VideoSettings {...base} captions={false} onCaptionsChange={vi.fn()} />,
    )
    const gear = screen.getByRole('button', { name: 'Settings' })
    gear.focus()
    rerender(<VideoSettings {...base} />)
    expect(document.activeElement).toBe(gear)
  })

  it('keeps focus in the list when the focused row itself goes', () => {
    const { rerender } = render(
      <VideoSettings {...base} captions={false} onCaptionsChange={vi.fn()} />,
    )
    screen.getByRole('menuitem', { name: /Captions/ }).focus()
    rerender(<VideoSettings {...base} />)
    expect(document.activeElement).toBe(screen.getAllByRole('menuitem')[0])
  })

  it('closes, and hands focus to the next control, when no row is left', () => {
    const onOpenChange = vi.fn()
    function Bar({ captions }: { captions: boolean }) {
      return (
        <div>
          <VideoSettings
            captions={captions ? false : undefined}
            onCaptionsChange={captions ? vi.fn() : undefined}
            onOpenChange={onOpenChange}
            open
          />
          <button type="button">Fullscreen</button>
        </div>
      )
    }
    const { rerender } = render(<Bar captions />)
    screen.getByRole('menuitem', { name: /Captions/ }).focus()
    rerender(<Bar captions={false} />)
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fullscreen' }))
  })

  it('places the menu again when the row appears or goes', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.querySelectorAll('[role="menuitem"]').length * 35
    })
    const rect = (top: number) => () =>
      ({ bottom: top + 42, height: 42, left: 0, right: 600, top, width: 600 }) as DOMRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.matches('[data-controls]') ? rect(0)() : rect(100)()
    })
    const { container, rerender } = render(
      <div data-controls>
        <VideoSettings {...base} {...rows} />
      </div>,
    )
    const panel = () => container.querySelector<HTMLElement>('[role="menu"]')!
    expect(panel().style.getPropertyValue('--menu-bottom')).toBe('42px')
    rerender(
      <div data-controls>
        <VideoSettings {...base} {...rows} captions={false} onCaptionsChange={vi.fn()} />
      </div>,
    )
    // Two rows are 70px of the 100 above the gear; three are 105 and sink into its box.
    expect(panel().style.getPropertyValue('--menu-max-height')).toBe('105px')
    expect(panel().style.getPropertyValue('--menu-bottom')).toBe('37px')
    rerender(
      <div data-controls>
        <VideoSettings {...base} {...rows} />
      </div>,
    )
    expect(panel().style.getPropertyValue('--menu-bottom')).toBe('42px')
  })
})
