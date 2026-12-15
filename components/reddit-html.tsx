import { InlineLoopMotion } from '@/components/islands/inline-loop-motion'
import type { SafeHtml } from '@/lib/view-models'

import styles from './reddit-html.module.css'

/**
 * The only place Reddit HTML reaches the page. It accepts
 * `SafeHtml` alone, which only the sanitizer can produce.
 */
export function RedditHtml({ html, className }: { html: SafeHtml; className?: string }) {
  const classes = className ? `${styles.root} ${className}` : styles.root
  return (
    <>
      <div className={classes} dangerouslySetInnerHTML={{ __html: html }} data-reddit-html="" />
      {/* The sanitizer drops <video>, so any here is an inline loop (lib/media/inline.ts). */}
      {html.includes('<video') ? <InlineLoopMotion /> : null}
    </>
  )
}
