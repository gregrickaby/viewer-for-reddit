import type { FeedSort, TimeRange } from '@/lib/url-state'

/** The names of the home feed's sorts, as the Sort menu shows them. */
export const SORT_LABELS: Record<FeedSort, string> = {
  best: 'Best',
  hot: 'Hot',
  new: 'New',
  top: 'Top',
  rising: 'Rising',
  relevance: 'Relevance',
  comments: 'Comments',
}

/** The names of Top's time ranges, as the time range menu shows them. */
export const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  hour: 'Now',
  day: 'Today',
  week: 'This Week',
  month: 'This Month',
  year: 'This Year',
  all: 'All Time',
}
