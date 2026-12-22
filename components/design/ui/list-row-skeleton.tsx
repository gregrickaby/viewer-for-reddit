import { ListRows } from '@/components/design/ui/list-row'

import styles from './list-row-skeleton.module.css'

/**
 * Placeholders shaped like list rows, with one busy label for assistive technology. Each row has
 * the height of a row with a one-line description. When the reader allows motion, one soft band
 * sweeps across all the shapes in step.
 *
 * @summary loading placeholders for a list of rows
 */
export function ListRowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-busy="true">
      <span className="visually-hidden">Loading…</span>
      <ListRows>
        {Array.from({ length: count }, (_, index) => (
          <li aria-hidden="true" className={styles.row} key={index}>
            <span className={`skeleton-sweep ${styles.shape} ${styles.picture}`} />
            <span className={styles.text}>
              <span className={`skeleton-sweep ${styles.shape} ${styles.name}`} />
              <span className={`skeleton-sweep ${styles.shape} ${styles.line}`} />
            </span>
            <span className={`skeleton-sweep ${styles.shape} ${styles.action}`} />
          </li>
        ))}
      </ListRows>
    </div>
  )
}
