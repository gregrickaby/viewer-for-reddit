import type { KeyboardEvent } from 'react'

/** Cmd or Ctrl+Enter in a comment's text box sends its form, unless a word is still composing. */
export function submitOnShortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.repeat) return
  if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey)) return
  if (event.nativeEvent.isComposing) return
  event.preventDefault()
  event.currentTarget.form?.requestSubmit()
}
