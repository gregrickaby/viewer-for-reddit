import 'server-only'

import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Set around a request a page makes by itself. Inside it `requireAuth()` answers an ended
 * session with an error instead of signing out, so the reader keeps their place.
 */
export const inPlace = new AsyncLocalStorage<boolean>()
