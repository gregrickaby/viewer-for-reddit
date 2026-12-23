import type { MetadataRoute } from 'next'

import { env } from '@/lib/env'
import { PRIVATE_PREFIXES, PUBLIC_PAGES } from '@/lib/site'

/**
 * The apps that draw a preview of a shared link. Slack, and Meta in some cases, fetch whatever
 * robots.txt says.
 */
const PREVIEW_BOTS = [
  'Slackbot',
  'Twitterbot',
  'facebookexternalhit',
  'LinkedInBot',
  'Discordbot',
  'WhatsApp',
]

/**
 * Search engines see only the public pages. Everything else needs a Reddit
 * session, so a crawler would only burn API budget and collect redirects.
 * Preview bots may also read post links and card pictures (ADR 0009): the longer
 * `allow` wins over `/r/` and `/api/`. The sign-in address a post link redirects
 * to, `/?next=`, is under no disallowed prefix.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: [...PUBLIC_PAGES], disallow: [...PRIVATE_PREFIXES] },
      {
        userAgent: PREVIEW_BOTS,
        allow: ['/r/*/comments/', '/api/card/'],
        disallow: [...PRIVATE_PREFIXES],
      },
    ],
    sitemap: new URL('/sitemap.xml', env.BASE_URL).href,
  }
}
