import type { SortOption } from '@/components/design/dropdown-menu'

/** The home feed's sorts: text only, with Rising last. */
export type FeedSort = 'best' | 'hot' | 'new' | 'top' | 'rising'

/** Best through Rising, each a link to `/?sort=<value>`. */
export const FEED_SORTS: SortOption<FeedSort>[] = (
  ['best', 'hot', 'new', 'top', 'rising'] as const
).map((value) => ({
  value,
  label: value[0]!.toUpperCase() + value.slice(1),
  href: `/?sort=${value}`,
}))
