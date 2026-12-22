import { beforeEach, describe, expect, it, vi } from 'vitest'

const getUserFlairChoices = vi.fn()
const selectUserFlair = vi.fn()
vi.mock('@/lib/reddit/user-flair', () => ({ getUserFlairChoices, selectUserFlair }))
vi.mock('@/lib/auth/session', () => ({ SessionUnavailableError: class extends Error {} }))
const refresh = vi.fn()
vi.mock('next/cache', () => ({ refresh }))

const { loadUserFlair, saveUserFlair } = await import('@/app/actions/user-flair')
const { RedditAuthError, RedditScopeError } = await import('@/lib/reddit/errors')
const { inPlace } = await import('@/lib/auth/in-place')

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.set(key, value)
  return data
}

beforeEach(() => {
  getUserFlairChoices.mockReset().mockResolvedValue({ status: 'ready', choices: [] })
  selectUserFlair.mockReset()
  refresh.mockReset()
})

describe('loadUserFlair', () => {
  it('gives the community’s flairs', async () => {
    await expect(loadUserFlair('ferns')).resolves.toEqual({
      ok: true,
      data: { status: 'ready', choices: [] },
    })
  })

  it.each(['../x', 'u_someone', 'a b', 42])('turns %s away', async (name) => {
    await expect(loadUserFlair(name as string)).resolves.toMatchObject({ ok: false })
    expect(getUserFlairChoices).not.toHaveBeenCalled()
  })

  it('answers an ended session without signing the reader out', async () => {
    // With no refresh cookie, only a request run in place gets an error rather than a redirect.
    getUserFlairChoices.mockImplementation(async () => {
      if (inPlace.getStore()) throw new RedditAuthError()
      throw new Error('signed the reader out')
    })
    await expect(loadUserFlair('ferns')).resolves.toMatchObject({ error: { code: 'SIGNED_OUT' } })
  })

  it('says a missing permission', async () => {
    getUserFlairChoices.mockRejectedValue(new RedditScopeError('flair'))
    await expect(loadUserFlair('ferns')).resolves.toMatchObject({ error: { code: 'SCOPE' } })
  })
})

describe('saveUserFlair', () => {
  it('saves the picked flair and its words, then draws the page again', async () => {
    const result = await saveUserFlair(form({ name: 'ferns', flairId: 'a-1', flairText: ' Hi ' }))
    expect(result).toMatchObject({ ok: true })
    expect(selectUserFlair).toHaveBeenCalledWith('ferns', 'a-1', 'Hi')
    expect(refresh).toHaveBeenCalled()
  })

  it('clears with no flair', async () => {
    await saveUserFlair(form({ name: 'ferns', flairId: '' }))
    expect(selectUserFlair).toHaveBeenCalledWith('ferns', null, undefined)
  })

  it.each([
    { name: '../x', flairId: 'a' },
    { name: 'u_someone', flairId: 'a' },
    { name: 'ferns', flairId: 'a b' },
    { name: 'ferns', flairId: 'a', flairText: 'x'.repeat(65) },
    { name: 'ferns' },
  ] as Record<string, string>[])('turns %o away', async (fields) => {
    await expect(saveUserFlair(form(fields))).resolves.toMatchObject({ ok: false })
    expect(selectUserFlair).not.toHaveBeenCalled()
  })

  it('turns away what is not a form', async () => {
    await expect(saveUserFlair(null as never)).resolves.toMatchObject({ ok: false })
  })
})
