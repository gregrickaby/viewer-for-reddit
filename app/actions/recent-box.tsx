'use server'

import type { ReactNode } from 'react'

import { recentBox } from '@/components/feed/recent-sidebar'
import type { ActionResult } from '@/lib/actions/result'
import { runInPlace } from '@/lib/actions/run-action'
import { getRecentPosts } from '@/lib/reddit/recent'

/**
 * Home's box of recent posts, rendered again for a reader who has come back to Home, so the
 * feed isn't reloaded. An ended session is answered, never signed out on.
 */
export async function loadRecentPosts(): Promise<ActionResult<ReactNode>> {
  return runInPlace(async () => recentBox(await getRecentPosts()))
}
