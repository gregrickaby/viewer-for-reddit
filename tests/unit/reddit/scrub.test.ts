import { describe, expect, it } from 'vitest'

import { FIXTURE_USER, scrub, scrubMe } from '@/scripts/reddit/scrub'

describe('fixture scrubbing', () => {
  it('replaces the username everywhere, case-insensitively, as a whole word', () => {
    const input = {
      author: 'GregR',
      permalink: '/user/gregr/saved',
      title: 'gregrickaby is not gregr',
      modhash: 'secret',
    }
    expect(scrub(input, 'GregR')).toEqual({
      author: FIXTURE_USER,
      permalink: `/user/${FIXTURE_USER}/saved`,
      title: `gregrickaby is not ${FIXTURE_USER}`,
    })
  })

  it('replaces a login that starts or ends with a hyphen', () => {
    expect(scrub({ a: '-gr-', b: '/user/-gr-/x u_-gr-', c: '-gr-x' }, '-gr-')).toEqual({
      a: FIXTURE_USER,
      b: `/user/${FIXTURE_USER}/x u_${FIXTURE_USER}`,
      c: '-gr-x',
    })
  })

  it('replaces the login in a profile name, after u_', () => {
    expect(scrub({ display_name: 'u_GregR', other: 'u_GregRite' }, 'GregR')).toEqual({
      display_name: `u_${FIXTURE_USER}`,
      other: 'u_GregRite',
    })
  })

  it('drops what the account voted, saved, followed and wears', () => {
    const post = (likes: boolean | null) => ({
      likes,
      saved: true,
      hidden: true,
      clicked: true,
      visited: true,
      user_is_subscriber: true,
      user_has_favorited: true,
      user_flair_text: 'Team',
      user_flair_richtext: [{ e: 'text', t: 'Team' }],
      user_is_banned: null,
    })
    const clean = scrub([post(true), post(true), post(true), post(null)], 'GregR') as Array<
      ReturnType<typeof post>
    >
    for (const item of clean) {
      expect(item).toMatchObject({
        saved: false,
        hidden: false,
        clicked: false,
        visited: false,
        user_is_subscriber: false,
        user_has_favorited: false,
        user_flair_text: null,
        user_flair_richtext: [],
        user_is_banned: null,
      })
    }
    // Votes are made up in turn, so the types still come out as true, false or null.
    expect(clean.map((item) => item.likes)).toEqual([true, false, null, true])
  })

  it('escapes regex characters in usernames', () => {
    expect(scrub({ a: 'a-b.c' }, 'a-b.c')).toEqual({ a: FIXTURE_USER })
  })

  it('passes non-object /api/v1/me responses through', () => {
    expect(scrubMe(null, 'x')).toBeNull()
    expect(scrubMe('text', 'x')).toBe('text')
  })

  it('keeps only public fields from /api/v1/me', () => {
    const me = {
      name: 'GregR',
      id: '1',
      total_karma: 5,
      pref_nightmode: true,
      coins: 9,
      inbox_count: 3,
    }
    expect(scrubMe(me, 'GregR')).toEqual({ name: FIXTURE_USER, id: '1', total_karma: 5 })
  })
})
