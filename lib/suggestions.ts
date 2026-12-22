import type { SearchSuggestion } from '@/components/design/search/search-box'
import { plural } from '@/lib/format'
import type { SubredditView } from '@/lib/view-models'

/** The most communities the search box lists. */
const MAX_SUGGESTIONS = 8

/** A community as a row in the search box's list. People who turn up in the results are left out. */
export function mapSuggestion(community: SubredditView): SearchSuggestion {
  return {
    href: community.href,
    name: community.name,
    src: community.icon,
    color: community.color,
    nsfw: community.nsfw,
    quarantined: community.quarantined,
    detail: community.subscribers === null ? null : plural(community.subscribers, 'member'),
  }
}

/** The first communities of a search result, as rows. */
export function mapSuggestions(items: SubredditView[]): SearchSuggestion[] {
  return items
    .filter((item) => item.kind === 'community')
    .slice(0, MAX_SUGGESTIONS)
    .map(mapSuggestion)
}
