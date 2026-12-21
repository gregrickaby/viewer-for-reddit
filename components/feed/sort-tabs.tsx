import styles from './feed.module.css'

export function SortTabsSkeleton() {
  return (
    <div aria-hidden="true" className={styles.toolbar}>
      <span className={`skeleton ${styles.tabsSkeleton}`} />
    </div>
  )
}
