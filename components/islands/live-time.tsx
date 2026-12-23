'use client'

import { useSyncExternalStore } from 'react'

import { timeAgo } from '@/lib/format'

/** How often relative times are redrawn. */
export const TICK_MS = 30_000
/** Timestamps updated per task, so a thread with hundreds doesn't block input. */
export const CHUNK = 50

/*
 * One shared timer for every timestamp on the page: a live thread can hold
 * hundreds of updates, and each would otherwise run its own interval. Ticks
 * count from the clock, not the timer, so skipping them in a hidden tab loses nothing.
 */
const started = Date.now()
let ticks = 0
let timer: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()
/** The tick each server render was first drawn on in this browser, by its `now`. */
const firstDrawn = new Map<number, number>()

function clockTicks() {
  return Math.floor((Date.now() - started) / TICK_MS)
}

function tick() {
  const current = clockTicks()
  if (document.hidden || current === ticks) return
  ticks = current
  const pending = [...listeners]
  const notify = () => {
    for (const listener of pending.splice(0, CHUNK)) listener()
    if (pending.length > 0) setTimeout(notify)
  }
  notify()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!timer) {
    // `ticks` stood still with nothing mounted. React reads it again once subscribed.
    ticks = clockTicks()
    timer = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', tick)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      clearInterval(timer)
      timer = undefined
      document.removeEventListener('visibilitychange', tick)
    }
  }
}

function getTicks() {
  return ticks
}

function drawnAt(now: number) {
  // A server never forgets, and its renders don't tick.
  if (typeof window === 'undefined') return 0
  let at = firstDrawn.get(now)
  if (at === undefined) {
    at = clockTicks()
    firstDrawn.set(now, at)
  }
  return at
}

/**
 * The render time moved forward by the ticks since that render was first drawn here, so a page
 * the browser kept shows its real age. The first render matches the server's.
 */
export function useLiveNow(now: number): number {
  const current = useSyncExternalStore(subscribe, getTicks, () => 0)
  return now + Math.max(0, current - drawnAt(now)) * TICK_MS
}

/** A relative time ("3 hr. ago") that keeps counting after the server rendered it. */
export function LiveTime({ utc, now }: { utc: number; now: number }) {
  return timeAgo(utc, useLiveNow(now))
}
