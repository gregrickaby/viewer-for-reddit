import type { IndexEntry } from 'storybook/internal/types'

type Sortable = Pick<IndexEntry, 'name' | 'type'>

/** The order inside one component: the docs page first, then stories A to Z by name. */
export function byDocsThenName(a: Sortable, b: Sortable): number {
  return (
    Number(b.type === 'docs') - Number(a.type === 'docs') ||
    a.name.localeCompare(b.name, 'en', { numeric: true })
  )
}
