import type { ReactNode } from 'react'

import { Button } from '@/components/design/ui/button'
import { Icon } from '@/components/design/ui/icon'

import styles from './hidden-post.module.css'

interface HiddenPostProps {
  /** A Server Action or an address for Undo's form, so it works without script. */
  action?: string | ((formData: FormData) => void | Promise<void>)
  /** Hidden inputs for Undo's form, such as the post's name. */
  fields?: ReactNode
  /** Undo is running: the button reads as busy and ignores presses, and keeps focus. */
  pending?: boolean
  /** Says why Undo failed, such as `Couldn't undo. Try again.`, in a line under the row. */
  error?: string | null
}

/**
 * What a feed shows in place of a post after Hide: a short gray row saying the post is hidden,
 * with an Undo button. It matches the notice's box and takes the card's place in the feed, so
 * the posts around it don't move more than they must. Undo is a submit button, so it works
 * without script.
 *
 * @summary the row that replaces a hidden post, with Undo
 */
export function HiddenPost({ action, error = null, fields, pending = false }: HiddenPostProps) {
  return (
    <div className={styles.slot}>
      <div className={styles.row}>
        <Icon name="hide" size={24} />
        <p className={styles.text}>Post hidden</p>
        <form
          action={action}
          className={styles.form}
          method={typeof action === 'string' ? 'post' : undefined}
        >
          {fields}
          <Button
            aria-busy={pending || undefined}
            aria-disabled={pending || undefined}
            type={pending ? 'button' : 'submit'}
            variant="secondary"
          >
            Undo
          </Button>
        </form>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
