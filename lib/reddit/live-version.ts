import 'server-only'

import { isRedditHost } from './links'

/*
 * Interactive app posts, such as some game threads, can't run here. Reddit ends their text with
 * a sentence written for old Reddit and a link to the full post: the sentence comes off and the
 * link is offered on its own.
 */

const LINK_OPEN = String.raw`<a\s(?:[^>]*?\s)?href="([^"]*)"[^>]*>\s*`

/** Only at the very end of the text, so a post that quotes the sentence keeps it. */
const NOTICE = new RegExp(
  String.raw`This post contains content not supported on old Reddit\.(?:\s|<br\s*/?>|</p>\s*<p>)*` +
    `(?:${LINK_OPEN}Click here to view the full post\\s*</a>|` +
    `${LINK_OPEN}Click here\\s*</a>\\s*to view the full post)` +
    String.raw`\.?(?=\s*</p>\s*(?:</div>)?\s*(?:<!-- SC_ON -->)?\s*$)`,
)

function redditUrl(href: string): string | null {
  const url = URL.parse(href.replaceAll('&amp;', '&'), 'https://www.reddit.com')
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null
  if (!isRedditHost(url.hostname) || url.username || url.password) return null
  url.protocol = 'https:'
  return url.href
}

/**
 * A post's self text, as Reddit's HTML, without the closing "not supported" sentence, and the
 * reddit.com address it linked. Any other text comes back as it is, with no address.
 */
export function splitLiveVersion(html: string | null | undefined): {
  html: string | null
  liveUrl: string | null
} {
  const match = html ? NOTICE.exec(html) : null
  const liveUrl = match ? redditUrl(match[1] ?? match[2]!) : null
  if (!html || !match || !liveUrl) return { html: html ?? null, liveUrl: null }
  const before = html.slice(0, match.index)
  const after = html.slice(match.index + match[0].length)
  // A paragraph that held nothing but the sentence goes with it.
  const rest = /<p>\s*$/.test(before)
    ? before.replace(/<p>\s*$/, '') + after.replace(/^\s*<\/p>/, '')
    : before.trimEnd() + after
  return { html: rest, liveUrl }
}
