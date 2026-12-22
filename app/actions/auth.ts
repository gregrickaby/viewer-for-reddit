'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import {
  ACCESS_COOKIE,
  ENDED_COOKIE,
  REFRESH_COOKIE,
  sessionCookie,
  unsealRefresh,
} from '@/lib/auth/cookies'
import { revokeToken } from '@/lib/auth/oauth'
import { logger } from '@/lib/logger'
import { RECENT_COOKIE } from '@/lib/recent-posts'
import { forgetReader } from '@/lib/reddit/reader-cache'

/**
 * User-initiated sign-out: revoke at Reddit (best-effort),
 * clear the session, and return to the landing page. A revocation that fails is tried once
 * more; if that fails too, the landing page says where on Reddit to remove the app.
 */
export async function signOut(): Promise<void> {
  const jar = await cookies()
  const refresh = await unsealRefresh(jar.get(REFRESH_COOKIE)?.value)

  const revoked =
    !refresh ||
    (await revokeToken(refresh.refreshToken)) ||
    (await revokeToken(refresh.refreshToken))
  if (!revoked) logger.warn('[auth] token revocation failed; clearing cookies anyway')

  forgetReader(refresh?.username)
  jar.delete(sessionCookie(ACCESS_COOKIE))
  jar.delete(sessionCookie(REFRESH_COOKIE))
  // Signing out is the reader's own doing: no "session ended" on the next page.
  jar.delete(ENDED_COOKIE)
  jar.delete({ name: RECENT_COOKIE, path: '/', secure: true })
  if (refresh) logger.info('[auth] signed out')
  redirect(revoked ? '/' : '/?error=revoke_failed')
}
