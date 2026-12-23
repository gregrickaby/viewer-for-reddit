import { Reddit_Sans } from 'next/font/google'

/**
 * The signed-out pages' typeface. `SiteShell` sets it. It isn't preloaded: the signed-in app uses
 * the device font and draws the name in its header as an SVG, and the 404 page is part of every
 * route, so a preload would reach it.
 */
export const publicFont = Reddit_Sans({
  subsets: ['latin'],
  variable: '--font-reddit-sans',
  display: 'swap',
  preload: false,
})
