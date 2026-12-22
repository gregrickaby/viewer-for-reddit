'use client'

/**
 * Put inside a form that shrinks when focus leaves it. A press outside moves focus before the
 * press ends, so without this the page shifts under the pointer and the click misses. The form
 * keeps its height until the press is over.
 *
 * @summary keeps a form's height while a press outside it is under way
 */
export function HoldPress() {
  return (
    <span
      hidden
      ref={(marker) => {
        const form = marker?.parentElement
        if (!form) return
        const release = () => form.style.removeProperty('min-block-size')
        const hold = (event: MouseEvent) => {
          if (!form.contains(document.activeElement) || form.contains(event.target as Node)) return
          form.style.minBlockSize = `${form.offsetHeight}px`
        }
        // The click comes right after `mouseup`, so the release waits one turn for it.
        const end = () => void setTimeout(release)
        const events = ['mouseup', 'contextmenu', 'dragend', 'pointercancel'] as const
        document.addEventListener('mousedown', hold, true)
        for (const name of events) document.addEventListener(name, end, true)
        return () => {
          document.removeEventListener('mousedown', hold, true)
          for (const name of events) document.removeEventListener(name, end, true)
          release()
        }
      }}
    />
  )
}
