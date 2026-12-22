'use server'

import * as z from 'zod'

import type { SearchSuggestion } from '@/components/design/search/search-box'
import type { ActionResult } from '@/lib/actions/result'
import { invalid, runInPlace } from '@/lib/actions/run-action'
import { requireAuth } from '@/lib/auth/session'
import { searchSubreddits } from '@/lib/reddit/people'
import { suggestionAllowance } from '@/lib/reddit/rate-limit'
import { mapSuggestions } from '@/lib/suggestions'
import { parseFeedQuery } from '@/lib/url-state'

const Request = z.string().trim().min(1).max(100)

/**
 * Communities matching what is typed in the search box: one Reddit search, the first few. A
 * reader over the allowance gets an error result, which the box treats as no answer yet.
 */
export async function suggestCommunities(
  input: unknown,
): Promise<ActionResult<SearchSuggestion[]>> {
  const parsed = Request.safeParse(input)
  if (!parsed.success) return invalid()
  const q = parsed.data

  return runInPlace(async () => {
    const { username } = await requireAuth()
    suggestionAllowance.spend(username)
    const page = await searchSubreddits(q, parseFeedQuery({}))
    return mapSuggestions(page.items)
  })
}
