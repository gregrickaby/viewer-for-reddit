import { InlineLoopMotion } from '@/components/islands/inline-loop-motion'
import type { SafeHtml } from '@/lib/view-models'

import styles from './reddit-html.module.css'

/** A short stand-in for a text, to tell two apart. */
function hashOf(text: string): number {
  let hash = 0
  for (let index = 0; index < text.length; index++) {
    hash = (Math.imul(hash, 31) + text.charCodeAt(index)) | 0
  }
  return hash
}

/**
 * The only place Reddit HTML reaches the page. It accepts
 * `SafeHtml` alone, which only the sanitizer can produce.
 */
export function RedditHtml({
  html,
  className,
  translatable = false,
}: {
  html: SafeHtml
  className?: string
  /** Marks the text for `TranslateButton`. */
  translatable?: boolean
}) {
  const classes = className ? `${styles.root} ${className}` : styles.root
  return (
    <>
      <div
        className={classes}
        dangerouslySetInnerHTML={{ __html: html }}
        data-reddit-html=""
        data-translate={translatable ? '' : undefined}
      />
      {/* The sanitizer drops <video>, so any here is an inline loop (lib/media/inline.ts). */}
      {/* Keyed by the HTML, so an edited text's new loops are picked up. */}
      {html.includes('<video') ? <InlineLoopMotion key={hashOf(html)} /> : null}
    </>
  )
}
