import type { SortOption } from '@/components/design/dropdown-menu'
import { TIME_RANGES, type TimeRange } from '@/lib/url-state'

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

const RANGE_LABELS: Record<TimeRange, string> = {
  hour: 'Now',
  day: 'Today',
  week: 'This Week',
  month: 'This Month',
  year: 'This Year',
  all: 'All Time',
}

/** Now through All Time, each a link to `/?sort=top&t=<value>`. */
export const TIME_RANGE_OPTIONS: SortOption<TimeRange>[] = TIME_RANGES.map((value) => ({
  value,
  label: RANGE_LABELS[value],
  href: `/?sort=top&t=${value}`,
}))
