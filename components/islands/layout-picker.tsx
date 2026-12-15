'use client'

import { useId, useOptimistic, useState } from 'react'

import { setLayout } from '@/app/actions/settings'
import type { Layout } from '@/lib/settings'

import styles from './layout-picker.module.css'
import { useEnhancedForm } from './use-enhanced-form'

const OPTIONS: Array<{ value: Layout; label: string; description: string }> = [
  { value: 'full-bleed', label: 'Full bleed', description: 'Edge-to-edge media and big titles' },
  { value: 'grouped', label: 'Grouped', description: 'Posts on rounded cards' },
  { value: 'compact', label: 'Compact', description: 'Small thumbnails, more posts on screen' },
]

/**
 * "Layout": a segmented control of three submit buttons, so it posts without
 * JavaScript. With JS the styles switch at once through `data-layout`, and the
 * action re-renders the page for Compact's own markup.
 */
export function LayoutPicker({ layout }: { layout: Layout }) {
  const labelId = useId()
  const [confirmed, setConfirmed] = useState(layout)
  const [view, setView] = useOptimistic(confirmed)

  const { formProps } = useEnhancedForm(setLayout, {
    optimistic: (formData) => {
      const next = OPTIONS.find((option) => option.value === formData.get('layout'))?.value
      if (!next) return
      setView(next)
      document.documentElement.dataset.layout = next
    },
    settled: (result) => {
      if (result.ok) setConfirmed(result.data.layout)
      else document.documentElement.dataset.layout = confirmed
    },
  })

  const current = OPTIONS.find((option) => option.value === view) ?? OPTIONS[0]!

  return (
    <form {...formProps} className={styles.root}>
      <span className={styles.text}>
        <span className={styles.label} id={labelId}>
          Layout
        </span>
        <span className={styles.description}>{current.description}</span>
      </span>
      <div aria-labelledby={labelId} className={styles.options} role="group">
        {OPTIONS.map((option) => (
          <button
            aria-pressed={option.value === view}
            className={styles.option}
            key={option.value}
            name="layout"
            type="submit"
            value={option.value}
          >
            {option.label}
          </button>
        ))}
      </div>
    </form>
  )
}
