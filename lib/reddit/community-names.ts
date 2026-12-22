import 'server-only'

import * as z from 'zod'

import { joinedSubreddits, MAX_JOINED_SUBREDDITS } from './names'

/**
 * One community's name, or several joined with `+`, as a Server Action receives it: each part of a
 * joined one is checked. 23 fits a `u_` name at its longest (22) and the `+` after it.
 */
export const CommunityNames = z
  .string()
  .max(MAX_JOINED_SUBREDDITS * 23)
  .refine((name) => !name.includes('+') || joinedSubreddits(name) !== null)
