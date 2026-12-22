/** What the typed text is matched on: lower case, without spaces around it or a leading `r/`. */
export function filterNeedle(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^\/?r\//, '')
}

/** The rows whose community name has `needle` anywhere in it. */
export function filterRows<Row extends { label: string }>(rows: Row[], needle: string): Row[] {
  return rows.filter((row) => row.label.replace(/^r\//, '').toLowerCase().includes(needle))
}

/** What a screen reader is told about the result. */
export function matchNotice(count: number): string {
  if (count === 0) return 'No communities match'
  return count === 1 ? '1 community matches' : `${count} communities match`
}
