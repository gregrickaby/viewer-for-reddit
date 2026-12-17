import { describe, expect, it } from 'vitest'

import { mapSuggestion, mapSuggestions } from '@/lib/design-suggestions'
import { subredditView } from '@/tests/helpers/views'

describe('mapSuggestion', () => {
  it('maps a community to a row', () => {
    expect(
      mapSuggestion(subredditView({ subscribers: 105_000, nsfw: true, quarantined: true })),
    ).toEqual({
      href: '/r/pics',
      name: 'pics',
      src: 'https://styles.redditmedia.com/icon.png',
      color: '#553200',
      nsfw: true,
      quarantined: true,
      detail: '105K members',
    })
  })

  it('has no detail when the member count is unknown', () => {
    expect(mapSuggestion(subredditView({ subscribers: null })).detail).toBeNull()
  })

  it('says "1 member" for one', () => {
    expect(mapSuggestion(subredditView({ subscribers: 1 })).detail).toBe('1 member')
  })

  it('passes a missing icon and color through as null', () => {
    const row = mapSuggestion(subredditView({ icon: null, color: null }))
    expect(row.src).toBeNull()
    expect(row.color).toBeNull()
  })
})

describe('mapSuggestions', () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    subredditView({ name: `c${i}`, href: `/r/c${i}` }),
  )

  it('keeps at most 8', () => {
    expect(mapSuggestions(many).map((row) => row.name)).toEqual(
      many.slice(0, 8).map((view) => view.name),
    )
  })

  it('leaves out people', () => {
    const rows = mapSuggestions([subredditView({ kind: 'user', href: '/user/x' }), many[0]!])
    expect(rows.map((row) => row.href)).toEqual(['/r/c0'])
  })

  it('is empty for no results', () => {
    expect(mapSuggestions([])).toEqual([])
  })
})
