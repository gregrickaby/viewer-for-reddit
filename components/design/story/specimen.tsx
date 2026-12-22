import styles from './specimen.module.css'

interface TypeSpecimenProps {
  /** The token name, such as `--type-body`. */
  token: string
  /** What the style is used for. */
  use: string
  weight: number
  /** Size in pixels. */
  size: number
  /** Line height in pixels. */
  line: number
  /** Size from 768 pixels wide up, when it differs. */
  wideSize?: number
  /** Line height from 768 pixels wide up, when it differs. */
  wideLine?: number
}

/** The eight text styles as a table, each row drawn in its own style. */
export function TypeTable({ rows }: { rows: TypeSpecimenProps[] }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Token</th>
          <th scope="col">Weight, size and line</th>
          <th scope="col">Sample</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.token}>
            <th scope="row">
              {row.token}
              <br />
              {row.use}
            </th>
            <td>
              {row.weight} {row.size}/{row.line}
              {row.wideSize ? `, ${row.wideSize}/${row.wideLine} from 768px` : null}
            </td>
            <td style={{ font: `var(${row.token})`, color: 'var(--text-1)' }}>
              The quick brown fox
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The space scale as bars, one per token. */
export function SpaceTable({ rows }: { rows: { token: string; px: number }[] }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Token</th>
          <th scope="col">Size</th>
          <th scope="col">Sample</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.token}>
            <th scope="row">{row.token}</th>
            <td>{row.px}px</td>
            <td aria-label={`${row.token} sample`}>
              <div className={styles.bar} style={{ width: `var(${row.token})` }} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The corner radii as boxes, one per token. */
export function RadiusTable({ rows }: { rows: { token: string; px: number }[] }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Token</th>
          <th scope="col">Radius</th>
          <th scope="col">Sample</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.token}>
            <th scope="row">{row.token}</th>
            <td>{row.px}px</td>
            <td aria-label={`${row.token} sample`}>
              <div className={styles.box} style={{ borderRadius: `var(${row.token})` }} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
