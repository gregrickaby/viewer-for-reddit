import { vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'

/*
 * A small fake of Reddit's API behind `fetch`, for tests that count what the app asks of it.
 */

export const listing = (kind: string, items: unknown[]) => ({
  kind: 'Listing',
  data: { after: null, before: null, children: items.map((data) => ({ kind, data })) },
})

export const community = (name: string, more: object = {}) => ({
  ...sample('Subreddit'),
  id: name.toLowerCase(),
  display_name: name,
  subreddit_type: 'public',
  quarantine: false,
  user_is_moderator: false,
  ...more,
})

export const account = (name: string) => ({
  id: 'abc12',
  name,
  created_utc: 1_600_000_000,
  total_karma: 1,
  link_karma: 1,
  comment_karma: 0,
  verified: true,
  is_gold: false,
  icon_img: '',
  over_18: false,
})

interface Answers {
  /** The communities the joined list names, by the request's token. */
  joined?: (token: string) => string[]
  about?: (name: string, token: string) => object
  me?: (token: string) => object
  /** A response for a path that stands in for the usual one. */
  reply?: (path: string, token: string) => Response | undefined | Promise<Response | undefined>
  headers?: Record<string, string>
}

/** Stubs `fetch`, and returns the paths asked for, oldest first. */
export function fakeReddit({
  joined = () => ['pics'],
  about = (name) => community(name),
  me = () => account('alice'),
  reply,
  headers = {},
}: Answers = {}): string[] {
  const paths: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init: RequestInit) => {
      const token = new Headers(init.headers).get('authorization')!.replace('Bearer ', '')
      const path = url.pathname
      paths.push(path)
      const own = await reply?.(path, token)
      if (own) return own
      const json = (body: unknown) => Response.json(body, { headers })
      if (path === '/subreddits/mine/subscriber') {
        return json(
          listing(
            't5',
            joined(token).map((name) => community(name)),
          ),
        )
      }
      if (path === '/api/multi/mine') return json([])
      if (path === '/api/v1/me') return json(me(token))
      if (path.endsWith('/about/rules')) return json({ rules: [{ short_name: 'Be kind' }] })
      if (path.endsWith('/api/widgets')) return new Response('{}', { status: 403 })
      const name = /^\/r\/([^/]+)\/about$/.exec(path)?.[1]
      if (name) return json({ kind: 't5', data: about(name, token) })
      if (path.startsWith('/comments/')) {
        return json([listing('t3', [sample('Link')]), listing('t1', [])])
      }
      if (path.startsWith('/user/') && path.endsWith('/about')) {
        return json({ kind: 't2', data: account('bob') })
      }
      if (path.endsWith('post_requirements') || path.startsWith('/api/subscribe')) return json({})
      if (path.endsWith('flairselector')) return json({ choices: [] })
      return json(listing('t3', []))
    }),
  )
  return paths
}
