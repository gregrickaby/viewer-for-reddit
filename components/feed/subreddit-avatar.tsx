/* oxlint-disable nextjs/no-img-element -- a 20px Reddit-hosted icon */
import styles from './subreddit-avatar.module.css'

/** A community's icon in a circle, or its first letter on its brand color. Decorative: the name sits beside it. */
export function SubredditAvatar({
  name,
  icon,
  color,
}: {
  name: string
  icon: string | null
  color: string | null
}) {
  if (icon) {
    return (
      <img
        alt=""
        className={styles.avatar}
        decoding="async"
        height={20}
        loading="lazy"
        src={icon}
        width={20}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={styles.avatar}
      data-letter=""
      style={color ? { backgroundColor: color } : undefined}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  )
}
