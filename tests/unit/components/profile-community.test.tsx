// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ActivityComment } from '@/components/design/comments/activity-comment'
import { Community } from '@/components/design/community/community'
import { PostingRules } from '@/components/design/community/posting-rules'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { ThreadBackLink } from '@/components/islands/thread-back-link'
import { backLabel } from '@/lib/back-label'
import { communityTitle } from '@/lib/community-address'
import { communityName, communityPath } from '@/lib/format'
import { postView } from '@/tests/helpers/views'

vi.mock('@/components/design/ui/menu-panel', () => ({
  MenuPanel: ({ children }: { children: React.ReactNode }) => children,
  MenuPanelText: ({ children }: { children: React.ReactNode }) => children,
}))

afterEach(cleanup)

describe("a profile's community, u_name", () => {
  it('reads as the person and links to the profile', () => {
    expect(communityName('u_fernfan')).toBe('u/fernfan')
    expect(communityPath('u_fernfan')).toBe('/user/fernfan')
    expect(communityName('pics')).toBe('r/pics')
    expect(communityPath('pics')).toBe('/r/pics')
    expect(communityTitle('u_fernfan')).toBe('u/fernfan')
    expect(backLabel('/r/u_fernfan')).toBe('u/fernfan')
  })

  it('is named that way wherever a community is named', () => {
    render(
      <>
        <Community href="/user/fernfan" name="u_fernfan" />
        <CommunityPicker
          communities={[]}
          id="picker"
          selected={{ name: 'u_fernfan', icon: null }}
        />
        <PostingRules name="u_fernfan" rules={[{ name: 'Be kind' }]} />
        <ActivityComment
          author="fernfan"
          community={{ name: 'u_fernfan', href: '/user/fernfan' }}
          dateTime="2026-01-01T00:00:00.000Z"
          permalink="/r/u_fernfan/comments/abc/t/c1"
          postHref="/r/u_fernfan/comments/abc/t"
          postTitle="A title"
          time="now"
        />
        <ThreadBackLink postId="abc" subreddit="u_fernfan" />
      </>,
    )
    expect(document.body.textContent).not.toMatch(/r\/u_/)
    expect(screen.getByRole('heading', { name: 'u/fernfan rules' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Back.*u\/fernfan/ }).getAttribute('href')).toBe(
      '/user/fernfan',
    )
  })
})

describe('a feed row for a profile post', () => {
  it('links its community to the profile, with the picture Reddit sent', async () => {
    const { mapPostCard } = await import('@/components/feed/map-post-card')
    const card = mapPostCard(
      postView({ subreddit: 'u_fernfan', communityIcon: 'https://i.redd.it/fern.png' }),
      { blurNsfw: false, layout: 'feed', now: 1_700_000_060_000, slots: {} as never },
    )
    expect(card.community).toMatchObject({
      href: '/user/fernfan',
      src: 'https://i.redd.it/fern.png',
    })
  })
})
