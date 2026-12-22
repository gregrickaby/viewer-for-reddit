import type { SortOption } from '@/components/design/ui/dropdown-menu'
import { SORT_LABELS, TIME_RANGE_LABELS } from '@/lib/feed/sorts'
import { HOME_SORTS, TIME_RANGES, type FeedSort, type TimeRange } from '@/lib/url-state'

export type { FeedSort }

/** Best through Rising, each a link to `/?sort=<value>`. */
export const FEED_SORTS: SortOption<FeedSort>[] = HOME_SORTS.map((value) => ({
  value,
  label: SORT_LABELS[value],
  href: `/?sort=${value}`,
}))

/** Now through All Time, each a link to `/?sort=top&t=<value>`. */
export const TIME_RANGE_OPTIONS: SortOption<TimeRange>[] = TIME_RANGES.map((value) => ({
  value,
  label: TIME_RANGE_LABELS[value],
  href: `/?sort=top&t=${value}`,
}))
