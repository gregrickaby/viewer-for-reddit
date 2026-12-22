'use client'

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'

import { Icon } from '@/components/design/ui/icon'

import controls from './video-controls.module.css'
import styles from './video-settings.module.css'

/** The playback speeds on offer. */
export const SPEEDS = [0.5, 1, 1.5, 2] as const

/** The menu's width, in pixels. A narrower player makes it narrower. */
export const MENU_WIDTH = 208

/** The gap the menu keeps from the player's edges, in pixels. */
export const MENU_INSET = 4

/** How far the menu may sink into the empty top of the gear's box, when the list is a little too tall. */
const MAX_SINK = 6

type View = 'main' | 'speed' | 'quality' | 'captions'

/** A speed as the menu writes it: 1 gives `1x`, 1.5 gives `1.5x`. */
export function formatSpeed(speed: number): string {
  return `${speed}x`
}

/** Quality labels such as `720p`, highest first. Labels without a number keep their order, last. */
export function sortQualities(labels: readonly string[]): string[] {
  const height = (label: string) => {
    const match = /^\d+/.exec(label)
    return match ? Number(match[0]) : -1
  }
  return [...new Set(labels)].sort((a, b) => height(b) - height(a))
}

interface Box {
  left: number
  right: number
  top: number
}

/**
 * Where the menu goes: centered on the gear's box, and kept inside the player. `left` is measured
 * from the box's left edge. The menu may use all the height up to the player's top edge, and
 * sinks a few pixels into the box's empty top when the list is just taller than that (`content`
 * is the list's height); only then does it scroll.
 */
export function placeMenu(
  player: Box,
  anchor: { left: number; top: number; width: number },
  content = 0,
): { bottom: number; left: number; maxHeight: number; width: number } {
  const room = Math.max(0, player.right - player.left - MENU_INSET * 2)
  const width = Math.min(MENU_WIDTH, room)
  const centered = anchor.left + anchor.width / 2 - width / 2
  const left = Math.min(
    Math.max(centered, player.left + MENU_INSET),
    player.right - MENU_INSET - width,
  )
  const above = Math.max(0, anchor.top - player.top)
  const sink = Math.min(MAX_SINK, Math.max(0, content - above))
  return { bottom: 42 - sink, left: left - anchor.left, maxHeight: above + sink, width }
}

/** The menu's rows, in order. */
function itemsOf(panel: HTMLElement | null): HTMLElement[] {
  return panel ? [...panel.querySelectorAll<HTMLElement>('[role^="menuitem"]')] : []
}

interface PanelProps {
  captions: boolean | undefined
  enter: 'first' | 'last' | null
  gear: RefObject<HTMLButtonElement | null>
  hasSpeed: boolean
  id: string
  onChooseCaptions: (on: boolean) => void
  onChooseQuality: (quality: string | null) => void
  onChooseSpeed: (speed: number) => void
  onClose: () => void
  quality: string | null
  qualities: string[] | undefined
  speed: number
}

function SettingsPanel({
  captions,
  enter,
  gear,
  hasSpeed,
  id,
  onChooseCaptions,
  onChooseQuality,
  onChooseSpeed,
  onClose,
  qualities,
  quality,
  speed,
}: PanelProps) {
  const panel = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>('main')
  const hasCaptions = captions !== undefined
  // A list that has gone, as Captions can while the menu is open, is left for the main list for good.
  if (view === 'captions' && !hasCaptions) setView('main')
  const [from, setFrom] = useState<View | null>(null)

  const selected = quality !== null && qualities?.includes(quality) ? quality : null
  const hasQuality = !!qualities && qualities.length > 0
  const title =
    view === 'speed'
      ? 'Playback speed'
      : view === 'quality'
        ? 'Video quality'
        : view === 'captions'
          ? 'Captions'
          : 'Settings'

  // Centered on the gear's box, inside the player, whatever the player's size and view.
  useLayoutEffect(() => {
    const element = panel.current
    // The gear's own box: the gear itself grows on hover.
    const box = gear.current?.parentElement
    const player = box?.closest<HTMLElement>('[data-controls]')
    if (!element || !box || !player) return
    const place = () => {
      const next = placeMenu(
        player.getBoundingClientRect(),
        box.getBoundingClientRect(),
        element.scrollHeight,
      )
      element.style.setProperty('--menu-bottom', `${next.bottom}px`)
      element.style.setProperty('--menu-left', `${next.left}px`)
      element.style.setProperty('--menu-width', `${next.width}px`)
      element.style.setProperty('--menu-max-height', `${next.maxHeight}px`)
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(place)
    observer.observe(player)
    return () => observer.disconnect()
    // The Captions row changes the list's height.
  }, [gear, view, hasCaptions])

  // A focused Captions row that went leaves focus on the page: bring it back into the list.
  const hadCaptions = useRef(hasCaptions)
  useLayoutEffect(() => {
    const lost = hadCaptions.current && !hasCaptions
    hadCaptions.current = hasCaptions
    // Focus fell to the page only if it was in the row that went.
    if (lost && (!document.activeElement || document.activeElement === document.body)) {
      itemsOf(panel.current)[0]?.focus()
    }
    // Only the row going matters.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [hasCaptions])

  // Keyboard opens enter the menu. A change of view moves focus to what the new view starts on.
  const previous = useRef<View>(view)
  useEffect(() => {
    const items = itemsOf(panel.current)
    const before = previous.current
    previous.current = view
    if (view === 'main') {
      if (before === 'captions' && !from) items[0]?.focus()
      else if (from) items.find((item) => item.dataset.view === from)?.focus()
      else if (enter === 'first') items[0]?.focus()
      else if (enter === 'last') items[items.length - 1]?.focus()
      return
    }
    const checked = items.find((item) => item.getAttribute('aria-checked') === 'true')
    ;(checked ?? items[1] ?? items[0])?.focus()
    // Only a change of view moves focus.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [view])

  function open(next: View) {
    setFrom(null)
    setView(next)
  }

  function back() {
    setFrom(view)
    setView('main')
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      // The page goes on from the gear, which is outside the list: that closes the menu.
      gear.current?.focus()
      return
    }
    const items = itemsOf(panel.current)
    const at = items.indexOf(document.activeElement as HTMLElement)
    const move = (index: number) => {
      event.preventDefault()
      items[(index + items.length) % items.length]?.focus()
    }
    if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at < 0 ? items.length - 1 : at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(items.length - 1)
    else if (event.key === 'ArrowRight' && view === 'main') {
      const row = document.activeElement as HTMLElement | null
      const next = row?.dataset.view as View | undefined
      if (next) {
        event.preventDefault()
        open(next)
      }
    } else if (event.key === 'ArrowLeft' && view !== 'main') {
      event.preventDefault()
      back()
    }
  }

  return (
    <div
      aria-label={title}
      className={styles.panel}
      id={id}
      onKeyDown={key}
      ref={panel}
      role="menu"
      tabIndex={-1}
    >
      {view === 'main' ? (
        <>
          {hasQuality ? (
            <button
              aria-haspopup="menu"
              className={styles.row}
              data-view="quality"
              onClick={() => open('quality')}
              role="menuitem"
              tabIndex={-1}
              type="button"
            >
              <span>Video quality</span>
              <span className={styles.end}>
                <span className={styles.value}>{selected ?? 'Auto'}</span>
                <Icon name="chevron-right" size={12} />
              </span>
            </button>
          ) : null}
          {captions !== undefined ? (
            <button
              aria-haspopup="menu"
              className={styles.row}
              data-view="captions"
              onClick={() => open('captions')}
              role="menuitem"
              tabIndex={-1}
              type="button"
            >
              <span>Captions</span>
              <span className={styles.end}>
                <span className={styles.value}>{captions ? 'On' : 'Off'}</span>
                <Icon name="chevron-right" size={12} />
              </span>
            </button>
          ) : null}
          {hasSpeed ? (
            <button
              aria-haspopup="menu"
              className={styles.row}
              data-view="speed"
              onClick={() => open('speed')}
              role="menuitem"
              tabIndex={-1}
              type="button"
            >
              <span>Playback speed</span>
              <span className={styles.end}>
                <span className={styles.value}>{formatSpeed(speed)}</span>
                <Icon name="chevron-right" size={12} />
              </span>
            </button>
          ) : null}
        </>
      ) : (
        <>
          <button
            className={`${styles.row} ${styles.back}`}
            onClick={back}
            role="menuitem"
            tabIndex={-1}
            type="button"
          >
            <Icon name="chevron-left" size={12} />
            <span>{title}</span>
          </button>
          <hr aria-hidden="true" className={styles.divider} />
          {view === 'captions'
            ? [true, false].map((option) => (
                <Option
                  checked={option === captions}
                  key={String(option)}
                  label={option ? 'On' : 'Off'}
                  onChoose={() => {
                    onChooseCaptions(option)
                    onClose()
                  }}
                />
              ))
            : view === 'speed'
              ? SPEEDS.map((option) => (
                  <Option
                    checked={option === speed}
                    key={option}
                    label={formatSpeed(option)}
                    onChoose={() => {
                      onChooseSpeed(option)
                      onClose()
                    }}
                  />
                ))
              : [null, ...(qualities ?? [])].map((option) => (
                  <Option
                    checked={option === selected}
                    key={option ?? 'auto'}
                    label={option ?? 'Auto'}
                    onChoose={() => {
                      onChooseQuality(option)
                      onClose()
                    }}
                  />
                ))}
        </>
      )}
    </div>
  )
}

function Option({
  checked,
  label,
  onChoose,
}: {
  checked: boolean
  label: string
  onChoose: () => void
}) {
  return (
    <button
      aria-checked={checked}
      className={styles.row}
      onClick={onChoose}
      role="menuitemradio"
      tabIndex={-1}
      type="button"
    >
      <span className={styles.check}>{checked ? <Icon name="check" size={12} /> : null}</span>
      <span className={styles.option}>{label}</span>
    </button>
  )
}

interface VideoSettingsProps {
  /** Captions are on. Together with `onCaptionsChange`, it adds the Captions row. */
  captions?: boolean
  /** Called with the new choice. Without it there is no Captions row. */
  onCaptionsChange?: (on: boolean) => void
  /** The menu is open. */
  open: boolean
  /** A press outside the menu closed it. Called first, with the press. */
  onDismiss?: (event: PointerEvent) => void
  onOpenChange: (open: boolean) => void
  /** The quality labels the stream offers, such as `720p`. Without any there is no quality row. */
  qualities?: readonly string[]
  /** The chosen quality, or `null` for Auto. A label the stream no longer offers reads as Auto. */
  quality?: string | null
  /** Called with a quality label, or `null` for Auto. Without it there is no quality row. */
  onQualityChange?: (quality: string | null) => void
  /** Called with the chosen speed. Without it there is no speed row. */
  onSpeedChange?: (speed: number) => void
  /** The playback speed. */
  speed?: number
}

/**
 * The settings button and its menu: video quality, captions and playback speed. The menu sits above the
 * button, inside the player. It shows nothing when it has no rows.
 *
 * @summary the gear button and its settings menu
 */
export function VideoSettings({
  captions,
  onCaptionsChange,
  onDismiss,
  onOpenChange,
  onQualityChange,
  onSpeedChange,
  open,
  qualities,
  quality = null,
  speed = 1,
}: VideoSettingsProps) {
  const wrapper = useRef<HTMLDivElement>(null)
  const gear = useRef<HTMLButtonElement>(null)
  const [enter, setEnter] = useState<'first' | 'last' | null>(null)
  const menuId = useId()

  const sorted = qualities && onQualityChange ? sortQualities(qualities) : undefined
  const hasCaptions = captions !== undefined && !!onCaptionsChange
  const rows =
    (sorted && sorted.length > 0 ? 1 : 0) + (hasCaptions ? 1 : 0) + (onSpeedChange ? 1 : 0)

  function close(returnFocus: boolean) {
    setEnter(null)
    onOpenChange(false)
    if (returnFocus) gear.current?.focus()
  }

  // Light dismiss: a press or focus outside closes it, and Escape closes it and returns to the gear.
  useEffect(() => {
    if (!open) return
    const outside = (target: EventTarget | null) =>
      !!wrapper.current && !(target instanceof Node && wrapper.current.contains(target))
    const press = (event: PointerEvent) => {
      if (!outside(event.target)) return
      // The owner decides what a press on its own picture means besides closing the menu.
      onDismiss?.(event)
      setEnter(null)
      onOpenChange(false)
    }
    const focus = (event: FocusEvent) => {
      // Safari focuses the nearest focusable box around a button that is pressed: not a way out.
      const around = event.target instanceof Node && event.target.contains(wrapper.current)
      if (!outside(event.target) || around) return
      setEnter(null)
      onOpenChange(false)
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Nothing behind the player, such as a post open over the page, gets this Escape.
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      close(true)
    }
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('focusin', focus)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', press, true)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('keydown', escape, true)
    }
    // `close` and `onOpenChange` are fresh on every render; the listeners only need to follow `open`.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [open])

  // With every row gone, the gear goes too: close the menu, and give focus to the next control
  // instead of letting it fall to the page.
  const next = useRef<Element | null>(null)
  useLayoutEffect(() => {
    if (rows > 0) {
      next.current = wrapper.current?.nextElementSibling ?? null
      return
    }
    if (!open) return
    onOpenChange(false)
    if (!document.activeElement || document.activeElement === document.body) {
      ;(next.current as HTMLElement | null)?.focus()
    }
    // `onOpenChange` is fresh on every render; this follows the rows.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [rows])

  if (rows === 0) return null

  function toggle(detail: number) {
    if (open) {
      close(false)
      return
    }
    // Enter and Space click with no pointer: the keyboard goes into the menu, a pointer does not.
    setEnter(detail === 0 ? 'first' : null)
    onOpenChange(true)
  }

  function gearKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const last = event.key === 'ArrowUp'
    if (open) {
      const items = itemsOf(wrapper.current)
      ;(last ? items[items.length - 1] : items[0])?.focus()
      return
    }
    setEnter(last ? 'last' : 'first')
    onOpenChange(true)
  }

  return (
    <div className={styles.settings} ref={wrapper}>
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Settings"
        className={controls.button}
        data-settings
        onClick={(event) => toggle(event.detail)}
        onKeyDown={gearKey}
        ref={gear}
        type="button"
      >
        <Icon name="settings-filled" size={20} />
      </button>
      {open ? (
        <SettingsPanel
          captions={hasCaptions ? captions : undefined}
          enter={enter}
          gear={gear}
          hasSpeed={!!onSpeedChange}
          id={menuId}
          onChooseCaptions={(next) => onCaptionsChange?.(next)}
          onChooseQuality={(next) => onQualityChange?.(next)}
          onChooseSpeed={(next) => onSpeedChange?.(next)}
          onClose={() => close(true)}
          qualities={sorted}
          quality={quality}
          speed={speed}
        />
      ) : null}
    </div>
  )
}
