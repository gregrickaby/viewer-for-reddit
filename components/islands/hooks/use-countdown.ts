'use client'

import { useLayoutEffect, useState } from 'react'

/*
 * When each wait ends on this device's clock. It is remembered, so a panel drawn again (a page
 * the router kept) doesn't start over on a device whose clock is behind the server's.
 */
const deadlines = new Map<string, number>()

function deadlineFor(seconds: number, endsAt: number): number {
  const key = `${endsAt}:${seconds}`
  const known = deadlines.get(key)
  if (known !== undefined) return known
  // Never longer than the server said, however far behind this clock is.
  const deadline = Math.min(endsAt, Date.now() + seconds * 1000)
  deadlines.set(key, deadline)
  return deadline
}

/**
 * The whole seconds left of a wait, ticking down to 0. The first render is `seconds`, as the
 * server drew it. It reads the clock on each tick, and when the tab is shown again, so a
 * throttled background tab is right when it wakes.
 *
 * @param seconds how long the server said to wait, or 0 for no wait
 * @param endsAt when that wait ends, in epoch milliseconds
 */
export function useCountdown(seconds: number, endsAt: number): number {
  const [count, setCount] = useState({ seconds, endsAt, left: seconds })
  // A new wait starts from what the server said: state adjusted during render, not in an effect.
  if (count.seconds !== seconds || count.endsAt !== endsAt) {
    setCount({ seconds, endsAt, left: seconds })
  }

  useLayoutEffect(() => {
    if (seconds <= 0) return
    const deadline = deadlineFor(seconds, endsAt)
    let timer: ReturnType<typeof setTimeout> | undefined

    function tick() {
      clearTimeout(timer)
      const ms = Math.max(0, deadline - Date.now())
      setCount({ seconds, endsAt, left: Math.ceil(ms / 1000) })
      // Up to the next whole second, so late timers don't add up.
      if (ms > 0) timer = setTimeout(tick, ms % 1000 || 1000)
      else document.removeEventListener('visibilitychange', tick)
    }

    document.addEventListener('visibilitychange', tick)
    tick()
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [seconds, endsAt])

  return count.left
}
