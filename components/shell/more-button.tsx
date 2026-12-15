import styles from './more-menu.module.css'

export const MORE_MENU_ID = 'more-menu'

/** Opens `MoreMenu` ("•••") on phones, from the site header or a post's nav bar. */
export function MoreButton({ className }: { className?: string }) {
  return (
    <button
      aria-label="More"
      className={`${styles.trigger} ${className ?? ''}`.trim()}
      popoverTarget={MORE_MENU_ID}
      type="button"
    >
      <svg aria-hidden="true" focusable="false" height="22" viewBox="0 0 24 24" width="22">
        <circle cx="5" cy="12" r="1.8" />
        <circle cx="12" cy="12" r="1.8" />
        <circle cx="19" cy="12" r="1.8" />
      </svg>
    </button>
  )
}
