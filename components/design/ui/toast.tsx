import type { HTMLAttributes } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './toast.module.css'

interface ToastProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'> {
  /** `success` has a tick, `error` a red alert icon. */
  tone: 'success' | 'error'
  /** The one line or few that the bar says. */
  message: string
  /** Called by the Close button. */
  onClose: () => void
}

/**
 * One pop-up message: a near-black bar in light and a white one in dark, with an icon, the text
 * and a Close button. Long text wraps. It slides up as it appears, and only fades for readers who
 * ask for less motion. The page places it and announces it; the pointer and focus handlers on its
 * box are the caller's, so it can hold the message while someone reads it.
 *
 * @summary a pop-up message with a tick or alert icon and Close
 */
export function Toast({ message, onClose, tone, ...rest }: ToastProps) {
  return (
    <div {...rest} className={styles.toast} data-keeps-fade="" data-tone={tone}>
      <Icon name={tone === 'error' ? 'alert' : 'check'} size={20} />
      <p className={styles.message}>{message}</p>
      <button
        aria-label="Close notification"
        className={styles.close}
        onClick={onClose}
        type="button"
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  )
}
