import type { ReactNode } from 'react'

import styles from './fact-tiles.module.css'

interface Fact {
  /** A decorative mark in a peach square above the title. */
  icon?: ReactNode
  title: string
  /** One or two paragraphs, or a paragraph and a button. */
  body: ReactNode
}

interface FactTilesProps {
  /** The tiles, each a title and its body, in the order shown. */
  items: readonly Fact[]
  /** How many tiles sit across from 768px. A phone has one. */
  columns?: 2 | 3
  /** Numbers the tiles in order, each under an orange circle and with no box. */
  numbered?: boolean
}

/**
 * A list of short facts, each in its own bordered card under a level-three heading, with an icon
 * above it when given. Cards side by side share their rows, so titles, text and buttons line up.
 *
 * @summary a grid of titled tiles, numbered for steps
 */
export function FactTiles({ columns = 3, items, numbered = false }: FactTilesProps) {
  const List = numbered ? 'ol' : 'ul'
  const className = [
    styles.tiles,
    columns === 2 ? styles.two : styles.three,
    numbered ? styles.numbered : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <List className={className} role="list">
      {items.map((item) => (
        <li
          className={item.icon ? `${styles.tile} ${styles.iconed}` : styles.tile}
          key={item.title}
        >
          {item.icon ? <span className={styles.icon}>{item.icon}</span> : null}
          <h3 className={styles.title}>{item.title}</h3>
          {item.body}
        </li>
      ))}
    </List>
  )
}
