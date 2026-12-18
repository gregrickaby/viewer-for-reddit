import { cache } from 'react'

import { getMe } from '@/lib/reddit/reads'

/**
 * The signed-in person's picture, or null when Reddit can't be reached: the header and the bottom
 * bar work without it. Cached for the request, so both read it with one `getMe()`.
 */
export const getDesignAvatar = cache(() =>
  getMe().then(
    (me) => me.icon,
    () => null,
  ),
)
