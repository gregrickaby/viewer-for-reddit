import type { ReactNode } from 'react'

import styles from './state-table.module.css'

interface StateRow {
  label: string
  /** One entry per column. `null` shows "Not used". */
  cells: (ReactNode | null)[]
}

interface StateTableProps {
  title: string
  note: string
  columns: string[]
  rows: StateRow[]
}

/**
 * A grid with one row per variant, one column per state. Each cell carries
 * its column name in `data-state`, so a story can force pressed and focused with the pseudo
 * states addon (`FORCED_STATES` in `story/pseudo-states.ts`).
 */
export function StateTable({ columns, note, rows, title }: StateTableProps) {
  return (
    <section className={styles.section}>
      <h3 className={styles.heading}>{title}</h3>
      <p className={styles.note}>{note}</p>
      <table className={styles.table}>
        <thead>
          <tr>
            <td aria-label="Variant" />
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {columns.map((column, i) => {
                const cell = row.cells[i]
                return (
                  <td data-state={column.toLowerCase()} key={column}>
                    {cell ?? <span className={styles.unused}>Not used</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
