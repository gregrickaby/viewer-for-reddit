import { describe, expect, it, vi } from 'vitest'

import { mapPostCard } from '@/components/feed/map-post-card'
import { resolveRedditLink } from '@/lib/reddit/links'
import { postFlairFrom } from '@/lib/reddit/mappers/shared'
import { flairFilter, flairHref, parseFlair, parseSearchQuery } from '@/lib/url-state'
import { postView } from '@/tests/helpers/views'

vi.mock('server-only', () => ({}))

const AWKWARD = [
  'Highlight',
  'Free Talk',
  'Say "hi"',
  'back\\slash',
  '\\"both"\\',
  ':snoo: Help',
  'Q&A',
  'Ünï 🌿 code',
  ' padded ',
]

describe('flair filter address', () => {
  it('writes the address reddit.com uses', () => {
    const url = new URL(flairHref('nfl', 'Highlight')!, 'https://example.com')
    expect(url.pathname).toBe('/r/nfl')
    expect(url.searchParams.get('f')).toBe('flair_name:"Highlight"')
    expect(parseFlair('flair_name:"Highlight"')).toBe('Highlight')
  })

  it.each(AWKWARD)('gets %j back from the address', (name) => {
    const url = new URL(flairHref('nfl', name)!, 'https://example.com')
    expect(parseFlair(url.searchParams.get('f')!)).toBe(name)
  })

  it('escapes quotes and backslashes, so a name cannot end the quoted term', () => {
    expect(flairFilter('a" OR title:"b\\')).toBe('flair_name:"a\\" OR title:\\"b\\\\"')
  })

  it.each([
    undefined,
    '',
    'Highlight',
    'flair_name:Highlight',
    'flair_name:""',
    'flair_name:"  "',
    'flair_name:"a" OR title:"b"',
    'flair_name:"a\\"',
    'title:"a"',
    'flair_name:"a\nb"',
    `flair_name:"${'x'.repeat(101)}"`,
  ])('ignores %j', (value) => {
    expect(parseFlair(value)).toBeNull()
  })

  it('has no address for a name it would ignore', () => {
    expect(flairHref('nfl', '   ')).toBeNull()
  })
})

describe('a post card’s flair', () => {
  const flair = {
    text: 'Help',
    parts: [{ kind: 'text' as const, text: 'Help' }],
    backgroundColor: null,
    textColor: 'dark' as const,
    filter: 'Help',
  }
  const card = (subreddit: string, value = flair) =>
    mapPostCard({ ...postView(), subreddit, flair: value }, { blurNsfw: false, now: 0 }).flair

  it('links to that flair in the post’s community', () => {
    expect(card('pics')?.href).toBe('/r/pics?f=flair_name%3A%22Help%22')
  })

  it('is not a link on a profile’s post, or when it can’t be searched for', () => {
    expect(card('u_fern_keeper')?.href).toBeUndefined()
    expect(card('pics', { ...flair, filter: '' })?.href).toBeUndefined()
  })
})

describe('a post flair from Reddit', () => {
  it('shows no emoji codes, and searches for the raw text', () => {
    expect(postFlairFrom(':snoo: Match 12:30:00', '', 'dark')).toMatchObject({
      parts: [{ kind: 'text', text: 'Match 12:30:00' }],
      filter: ':snoo: Match 12:30:00',
    })
    expect(postFlairFrom(':snoo:', '', 'dark')).toBeNull()
    expect(postFlairFrom(null, null, null, [{ e: 'text', t: 'Rich' }])).not.toHaveProperty('filter')
  })
})

describe('reddit.com links the app has a page for', () => {
  it.each([
    [
      'https://www.reddit.com/r/nfl/?f=flair_name%3A%22Highlight%22',
      '/r/nfl?f=flair_name%3A%22Highlight%22',
    ],
    [
      'https://www.reddit.com/r/nfl/search/?q=flair%3A%22Free+Talk%22&sort=new',
      '/r/nfl/search?q=flair%3A%22Free+Talk%22&sort=new',
    ],
    [
      'https://sh.reddit.com/r/nfl/comments/abc123/title/?sort=new',
      '/r/nfl/comments/abc123/title?sort=new',
    ],
    ['https://www.reddit.com/search/?q=ferns', '/search?q=ferns'],
  ])('opens %s here', (from, href) => {
    expect(resolveRedditLink(from)).toEqual({ href, internal: true })
  })

  it.each(['https://www.reddit.com/r/nfl/wiki/index', 'https://old.reddit.com/r/nfl/about/rules'])(
    'leaves %s on reddit.com',
    (from) => {
      expect(resolveRedditLink(from)?.internal).toBe(false)
    },
  )
})

describe('parseSearchQuery', () => {
  it('defaults to relevance over all time, and takes what Reddit’s search can do', () => {
    expect(parseSearchQuery({})).toMatchObject({ sort: 'relevance', t: 'all' })
    expect(parseSearchQuery({ sort: 'comments', t: 'week' })).toMatchObject({
      sort: 'comments',
      t: 'week',
    })
    expect(parseSearchQuery({ sort: 'best', t: 'x' })).toMatchObject({
      sort: 'relevance',
      t: 'all',
    })
  })
})
