import styles from './external-icon.module.css'

/** The square-with-arrow mark for links that open in a new tab. Decorative. */
export function ExternalIcon() {
  return (
    <svg aria-hidden="true" className={styles.icon} focusable="false" viewBox="0 0 20 20">
      <path d="M15 11.5V16H4V5h4.5M12 3h5v5M17 3l-7.5 7.5" />
    </svg>
  )
}
