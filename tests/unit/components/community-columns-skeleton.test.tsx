import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

const usePathname = vi.fn<() => string | null>()
vi.mock('next/navigation', () => ({ usePathname }))

const { CommunityColumns } = await import('@/components/islands/community-columns')

const show = () =>
  renderServer(
    <CommunityColumns>
      <p>Loading</p>
    </CommunityColumns>,
  )

beforeEach(() => usePathname.mockReset())

describe('the columns a loading community page reserves', () => {
  it('reserves the sidebar column for one community', async () => {
    usePathname.mockReturnValue('/r/ferngrowers')
    expect(await show()).toContain('data-page-columns')
  })

  it.each(['/r/popular', '/r/All', '/r/ferns+mosses', '/r/ferns%2Bmosses', null])(
    'reserves none for %s',
    async (pathname) => {
      usePathname.mockReturnValue(pathname)
      const out = await show()
      expect(out).toContain('Loading')
      expect(out).not.toContain('data-page-columns')
    },
  )
})
