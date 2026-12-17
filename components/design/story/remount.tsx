import { useEffect, useState, type ReactNode } from 'react'

const EVENT = 'story-remount'

/**
 * Holds a story's content so its play function can put it back as it first rendered. A story a
 * person opens that loads a player when pressed ends with `remountStory`, so it rests on the
 * preview and not on a loaded player.
 */
export function Remountable({ children }: { children: ReactNode }) {
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    const again = () => setGeneration((value) => value + 1)
    document.addEventListener(EVENT, again)
    return () => document.removeEventListener(EVENT, again)
  }, [])
  return <div key={generation}>{children}</div>
}

/** Mounts a `Remountable`'s content again, with its state reset. */
export function remountStory() {
  document.dispatchEvent(new Event(EVENT))
}
