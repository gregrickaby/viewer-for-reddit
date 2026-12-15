import styles from './external-icon.module.css'

/** A chain link, for posts that point to an article. Decorative; drawn like `ExternalIcon`. */
export function ChainIcon() {
  return (
    <svg aria-hidden="true" className={styles.icon} focusable="false" viewBox="0 0 20 20">
      <path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1" />
      <path d="M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1" />
    </svg>
  )
}
