'use client'

import type { ComponentProps } from 'react'

/** A textarea that submits its form on ⌘/Ctrl+Enter, like Reddit. Without JavaScript it is a plain textarea. */
export function ShortcutTextarea(props: ComponentProps<'textarea'>) {
  return (
    <textarea
      {...props}
      onKeyDown={(event) => {
        props.onKeyDown?.(event)
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          event.currentTarget.form?.requestSubmit()
        }
      }}
    />
  )
}
