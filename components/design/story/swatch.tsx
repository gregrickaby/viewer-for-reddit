import type { ReactNode } from 'react'

import styles from './swatch.module.css'

interface SwatchProps {
  /** The token name, such as `--surface-page`. */
  name: string
  /** The light theme value, written as in the token file. */
  light: string
  /** The dark theme value. Same as `light` when the token doesn't change. */
  dark: string
}

/** One color token, light value on the left half and dark value on the right half. */
export function Swatch({ dark, light, name }: SwatchProps) {
  return (
    <figure className={styles.swatch}>
      <div className={styles.chips}>
        <div className={styles.light}>
          <div style={{ background: light, height: '100%' }} />
        </div>
        <div className={styles.dark}>
          <div style={{ background: dark, height: '100%' }} />
        </div>
      </div>
      <figcaption>
        <p className={styles.name}>{name}</p>
        <p className={styles.values}>
          Light {light}, dark {dark}
        </p>
      </figcaption>
    </figure>
  )
}

/** A responsive grid of swatches. */
export function SwatchGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>
}
