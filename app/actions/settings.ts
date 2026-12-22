'use server'

import { refresh } from 'next/cache'
import { cookies } from 'next/headers'
import * as z from 'zod'

import type { ActionResult } from '@/lib/actions/result'
import { invalid, runAction } from '@/lib/actions/run-action'
import { BLUR_COOKIE, FEED_VIEW_COOKIE, FEED_VIEWS, type FeedView } from '@/lib/settings'
import { isTheme, SETTINGS_MAX_AGE, THEME_COOKIE } from '@/lib/theme-cookie'

const cookieOptions = {
  path: '/',
  maxAge: SETTINGS_MAX_AGE,
  sameSite: 'lax',
  secure: true,
} as const

/** Saves the display mode for a form posted before the app's scripts run. */
export async function setTheme(formData: FormData): Promise<ActionResult> {
  if (!(formData instanceof FormData)) return invalid()
  // `pick` is the pressed row; without it, Enter on a radio sends the checked one as `theme`.
  const theme = formData.get('pick') ?? formData.get('theme')
  if (!isTheme(theme)) return invalid()
  return runAction(async () => {
    // Not httpOnly: the head script reads it before the page paints.
    ;(await cookies()).set(THEME_COOKIE, theme, { ...cookieOptions, httpOnly: false })
  })
}

/**
 * Media blur is applied by the server, so the page re-renders. It writes only
 * a cookie, so it needs no session either.
 */
export async function setBlurNsfw(formData: FormData): Promise<ActionResult<{ blur: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const blur = formData.get('blur')
  if (blur !== 'on' && blur !== 'off') return invalid()
  return runAction(async () => {
    ;(await cookies()).set(BLUR_COOKIE, blur, { ...cookieOptions, httpOnly: true })
    refresh()
    return { blur: blur === 'on' }
  })
}

const FeedViewInput = z.enum(FEED_VIEWS)

/**
 * The saved feed view is applied by the server, so the page re-renders. It
 * writes only a cookie, so it needs no session. A plain form post works
 * without JavaScript.
 */
export async function setFeedView(formData: FormData): Promise<ActionResult<{ view: FeedView }>> {
  if (!(formData instanceof FormData)) return invalid()
  const parsed = FeedViewInput.safeParse(formData.get('view'))
  if (!parsed.success) return invalid()
  const view = parsed.data
  return runAction(async () => {
    ;(await cookies()).set(FEED_VIEW_COOKIE, view, { ...cookieOptions, httpOnly: true })
    refresh()
    return { view }
  })
}
