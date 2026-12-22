import 'server-only'

import { requireAuth, type Auth } from '@/lib/auth/session'

import { noteReader } from './rate-limit'

/** `requireAuth`, which also tells the request budget whose this access token is. */
export async function requireReader(): Promise<Auth> {
  const auth = await requireAuth()
  noteReader(auth.accessToken, auth.username)
  return auth
}
