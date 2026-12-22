'use server'

import { refresh } from 'next/cache'
import { cookies } from 'next/headers'

import type { ActionResult } from '@/lib/actions/result'
import { runAction } from '@/lib/actions/run-action'
import { RECENT_COOKIE } from '@/lib/recent-posts'

/**
 * Forgets the posts this browser opened. It only deletes a cookie, so it needs no session, and
 * a plain form post works without JavaScript.
 */
export async function clearRecentPosts(): Promise<ActionResult> {
  return runAction(async () => {
    ;(await cookies()).delete({ name: RECENT_COOKIE, path: '/', secure: true })
    refresh()
  })
}
