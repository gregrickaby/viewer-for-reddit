import 'server-only'

import { redditFetch } from './client'
import { parseResponse } from './listing'
import { RulesResponse } from './schemas/community-panel'

/**
 * A community's rules as Reddit sends them, read with `token` and saved nowhere. Callers check
 * `name` with `isSubredditName` first.
 */
export async function readRules(name: string, token: string) {
  const path = `/r/${name}/about/rules`
  return parseResponse(await redditFetch(path, { token }), RulesResponse, path).rules
}
