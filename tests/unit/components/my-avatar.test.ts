import { describe, expect, it, vi } from 'vitest'

const getMe = vi.fn()
vi.mock('@/lib/reddit/reads', () => ({ getMe }))

const { getMyAvatar } = await import('@/components/shell/my-avatar')

describe('getMyAvatar', () => {
  it('is the picture of the signed-in person', async () => {
    getMe.mockResolvedValueOnce({ icon: 'https://styles.redditmedia.com/a.png' })
    expect(await getMyAvatar()).toBe('https://styles.redditmedia.com/a.png')
  })

  it('is null when Reddit has no picture or can not be reached', async () => {
    getMe.mockResolvedValueOnce({ icon: null })
    expect(await getMyAvatar()).toBeNull()
    getMe.mockRejectedValueOnce(new Error('rate limited'))
    expect(await getMyAvatar()).toBeNull()
  })
})
