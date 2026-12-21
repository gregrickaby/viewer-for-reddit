'use server'

import { refresh } from 'next/cache'
import { cookies } from 'next/headers'
import * as z from 'zod'

import type { ActionResult } from '@/lib/actions/result'
import { invalid, runAction } from '@/lib/actions/run-action'
import { BLUR_COOKIE, FEED_VIEW_COOKIE, FEED_VIEWS, isTheme, type FeedView } from '@/lib/settings'
import { SETTINGS_MAX_AGE, THEME_COOKIE } from '@/lib/theme-cookie'

const cookieOptions = {
  path: '/',
  maxAge: SETTINGS_MAX_AGE,
  sameSite: 'lax',
  secure: true,
} as const

/**
 * The no-JS path for the theme. With JavaScript, `ThemeSetting` applies the
 * theme and writes the cookie itself, so nothing needs re-rendering. A cookie
 * is all it touches, so it needs no session.
 */
export async function setTheme(formData: FormData): Promise<ActionResult> {
  if (!(formData instanceof FormData)) return invalid()
  const theme = formData.get('theme')
  if (!isTheme(theme)) return invalid()
  // Not httpOnly: the no-flash head script reads it.
  ;(await cookies()).set(THEME_COOKIE, theme, { ...cookieOptions, httpOnly: false })
  return { ok: true, data: undefined }
}

/**
 * Media blur is applied by the server, so the page re-renders. It writes only
 * a cookie, so it needs no session either.
 */
export async function setBlurNsfw(formData: FormData): Promise<ActionResult<{ blur: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const blur = formData.get('blur')
  if (blur !== 'on' && blur !== 'off') return invalid()
  ;(await cookies()).set(BLUR_COOKIE, blur, { ...cookieOptions, httpOnly: true })
  refresh()
  return { ok: true, data: { blur: blur === 'on' } }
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
