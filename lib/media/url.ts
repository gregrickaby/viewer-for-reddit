import 'server-only'

import { env } from '@/lib/env'
import { plainPath } from '@/lib/plain-path'

/*
 * Every media URL goes through here.
 * Hosts match exactly, or by suffix when the entry starts with a dot, so
 * `redd.it.evil.com` never passes as Reddit.
 */

/** Hosts that serve Reddit's own media: i., v., preview., external-preview.redd.it, thumbnails, icons. */
export const REDDIT_MEDIA_HOSTS = ['.redd.it', '.redditmedia.com', '.redditstatic.com'] as const

/** Whether `hostname` is one of `hosts`. An entry with a leading dot matches any subdomain. */
export function hostMatches(hostname: string, hosts: readonly string[]): boolean {
  const host = hostname.toLowerCase()
  return hosts.some((entry) => (entry.startsWith('.') ? host.endsWith(entry) : host === entry))
}

/**
 * A URL the browser will load as media: https only (http is upgraded, since
 * these are known media hosts), no credentials, and a host on the allowlist.
 */
export function safeMediaUrl(
  raw: unknown,
  hosts: readonly string[] = REDDIT_MEDIA_HOSTS,
): string | null {
  const url = parse(raw)
  if (!url) return null
  if (url.protocol === 'http:') url.protocol = 'https:'
  if (url.protocol !== 'https:' || url.username || url.password) return null
  return hostMatches(url.hostname, hosts) ? url.href : null
}

/** An outbound link the user may follow: http or https, any host but this site's own API. */
export function safeLinkUrl(raw: unknown): string | null {
  const url = parse(raw)
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null
  return isOwnApiUrl(url) ? null : url.href
}

/**
 * Whether an address leads to this site's own `/api/`. Reddit content never links there:
 * those addresses act for the signed-in reader. A relative address is read as this site's.
 */
export function isOwnApiUrl(raw: string | URL): boolean {
  const url = URL.parse(String(raw).trim(), env.BASE_URL)
  if (!url) return false
  const host = (name: string) => name.replace(/\.$/, '').replace(/^www\./, '')
  if (host(url.hostname) !== host(new URL(env.BASE_URL).hostname)) return false
  return /^\/api(?:\/|$)/.test(plainPath(url.pathname))
}

function parse(raw: unknown): URL | null {
  return typeof raw === 'string' ? URL.parse(raw.trim()) : null
}
