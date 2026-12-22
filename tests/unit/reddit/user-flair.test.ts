import { beforeEach, describe, expect, it, vi } from 'vitest'

import { mapSubreddit } from '@/lib/reddit/mappers/community'
import { Subreddit } from '@/lib/reddit/schemas/subreddit'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const requireAuth = vi.fn()
vi.mock('@/lib/auth/session', () => ({
  requireAuth,
  SessionUnavailableError: class extends Error {},
}))

const { getUserFlairChoices, selectUserFlair } = await import('@/lib/reddit/user-flair')
const { RedditApiError } = await import('@/lib/reddit/errors')

beforeEach(() => {
  redditFetch.mockReset()
  requireAuth.mockResolvedValue({ accessToken: 'tok', username: 'reader_one' })
})

describe('the reader’s flair on a community’s about page', () => {
  const about = {
    id: 'x',
    name: 't5_x',
    display_name: 'ferns',
    title: 'Ferns',
    url: '/r/ferns/',
    subreddit_type: 'public',
    created_utc: 1,
    user_flair_enabled_in_sr: true,
    can_assign_user_flair: true,
    user_flair_template_id: 'tpl-1',
    user_flair_text: 'Frond fan',
    user_flair_background_color: '#ff0000',
    user_flair_text_color: 'light',
  }
  const read = (more: object) => mapSubreddit(Subreddit.parse({ ...about, ...more })).userFlair

  it('is the flair, its template and whether the reader can pick one', () => {
    expect(read({})).toEqual({
      assignable: true,
      templateId: 'tpl-1',
      flair: {
        text: 'Frond fan',
        parts: [{ kind: 'text', text: 'Frond fan' }],
        backgroundColor: '#ff0000',
        textColor: 'light',
      },
    })
    expect(read({ user_flair_text: null, user_flair_template_id: null })).toEqual({
      assignable: true,
      templateId: null,
      flair: null,
    })
  })

  it('is left out when flair is off, or there is nothing to show or pick', () => {
    expect(read({ user_flair_enabled_in_sr: false })).toBeUndefined()
    expect(read({ user_flair_enabled_in_sr: null })).toBeUndefined()
    expect(read({ can_assign_user_flair: false, user_flair_text: null })).toBeUndefined()
    expect(read({ can_assign_user_flair: false })).toMatchObject({ assignable: false })
  })
})

describe('getUserFlairChoices', () => {
  it('reads the flairs the reader can give themselves', async () => {
    redditFetch.mockResolvedValue({
      choices: [{ flair_template_id: 'a', flair_text: 'Fan', flair_text_editable: true }],
    })
    await expect(getUserFlairChoices('ferns')).resolves.toEqual({
      status: 'ready',
      choices: [{ id: 'a', text: 'Fan', parts: [{ kind: 'text', text: 'Fan' }], editable: true }],
    })
    expect(redditFetch).toHaveBeenCalledWith('/r/ferns/api/flairselector', {
      token: 'tok',
      method: 'POST',
      form: { name: 'reader_one' },
    })
  })

  it('asks for a new sign-in without the flair permission, and no request', async () => {
    requireAuth.mockResolvedValue({ accessToken: 'tok', username: 'r', scopes: ['read'] })
    await expect(getUserFlairChoices('ferns')).resolves.toEqual({ status: 'sign-in', choices: [] })
    expect(redditFetch).not.toHaveBeenCalled()
  })
})

describe('selectUserFlair', () => {
  it.each([
    ['a flair with words', 'tpl', 'Mine', { flair_template_id: 'tpl', text: 'Mine' }],
    ['a flair', 'tpl', undefined, { flair_template_id: 'tpl' }],
    ['none, to clear it', null, undefined, {}],
  ])('sends %s', async (_, templateId, text, fields) => {
    redditFetch.mockResolvedValue({ json: { errors: [] } })
    await selectUserFlair('ferns', templateId, text)
    expect(redditFetch).toHaveBeenCalledWith('/r/ferns/api/selectflair', {
      token: 'tok',
      method: 'POST',
      form: { api_type: 'json', name: 'reader_one', ...fields },
    })
  })

  it('throws what Reddit refuses inside a 200', async () => {
    redditFetch.mockResolvedValue({ json: { errors: [['BAD_FLAIR', 'no', 'text']] } })
    await expect(selectUserFlair('ferns', 'tpl')).rejects.toBeInstanceOf(RedditApiError)
  })
})
