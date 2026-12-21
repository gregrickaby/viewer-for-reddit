'use client'

import { useState, type ReactNode } from 'react'

import styles from '@/components/thread/comment-tree.module.css'

import { DesignCommentBox } from './design-comment-box'

/**
 * A comment's Reply `<details>`, shown under the comment. A thread can show hundreds of
 * comments, so the comment box island mounts only once the details first opens. Until then it
 * holds `fallback`, the same form rendered on the server, which also posts without JavaScript.
 */
export function DesignReplyDetails({
  parent,
  me,
  fallback,
}: {
  parent: string
  me: string
  fallback: ReactNode
}) {
  const [opened, setOpened] = useState(false)
  return (
    <details
      className={styles.inline}
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true)
      }}
    >
      <summary className={styles.action}>Reply</summary>
      {opened ? <DesignCommentBox label="Reply" me={me} parent={parent} /> : fallback}
    </details>
  )
}
