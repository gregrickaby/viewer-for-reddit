// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ActivityComment, ReplyLine } from '@/components/design/comments/activity-comment'
import { CommunityRow } from '@/components/design/community/community-row'
import { ProfileAbout } from '@/components/design/people/profile-about'
import { ProfileHeader } from '@/components/design/people/profile-header'
import { SearchPanelGroup } from '@/components/design/search/search-panel'
import { SearchPost } from '@/components/design/search/search-post'
import { SearchSection } from '@/components/design/search/search-section'
import type { ListItem } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { imageSet, postView } from '@/tests/helpers/views'

vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))

const { SearchPostRows } = await import('@/components/search/search-rows')

afterEach(cleanup)

const postProps = {
  commentCount: 12,
  community: 'pics',
  communityHref: '/r/pics',
  dateTime: '2023-11-14T22:13:20Z',
  href: '/r/pics/comments/abc/a_post',
  postId: 'abc',
  score: 1234,
  time: '5d ago',
  title: 'A post',
}

describe('SearchPost', () => {
  it('counts votes and comments, and has no thumbnail or tags by default', () => {
    const { container } = render(<SearchPost {...postProps} />)
    expect(screen.getByText('1.2K votes · 12 comments')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'A post' }).getAttribute('href')).toBe(postProps.href)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByText('NSFW')).toBeNull()
    expect(screen.queryByText('Spoiler')).toBeNull()
  })

  it('shows only the comments when the score is hidden', () => {
    render(<SearchPost {...postProps} commentCount={1} score={null} />)
    expect(screen.getByText('1 comment')).toBeTruthy()
  })

  it('names each tag the post has', () => {
    const { rerender } = render(<SearchPost {...postProps} nsfw />)
    expect(screen.getByText('NSFW')).toBeTruthy()
    expect(screen.queryByText('Spoiler')).toBeNull()

    rerender(<SearchPost {...postProps} spoiler />)
    expect(screen.getByText('Spoiler')).toBeTruthy()
    expect(screen.queryByText('NSFW')).toBeNull()

    rerender(<SearchPost {...postProps} nsfw spoiler />)
    expect(screen.getByText('NSFW')).toBeTruthy()
    expect(screen.getByText('Spoiler')).toBeTruthy()
  })

  it('draws the thumbnail, or covers it with its blurred copy when gated', () => {
    const thumb = { src: 'https://i.redd.it/a.jpg', blurred: 'https://i.redd.it/b.jpg' }
    const { container, rerender } = render(<SearchPost {...postProps} thumb={thumb} />)
    expect(container.querySelector('img')?.getAttribute('src')).toContain('a.jpg')

    rerender(<SearchPost {...postProps} gate nsfw thumb={thumb} />)
    expect(container.querySelector('img')?.getAttribute('src')).not.toContain('a.jpg')
    expect(container.querySelector('img')?.getAttribute('src')).toContain('b.jpg')

    rerender(<SearchPost {...postProps} gate spoiler thumb={{ src: thumb.src }} />)
    expect(container.querySelector('img')).toBeNull()
  })

  it('shows the community picture when it has one', () => {
    const { container } = render(
      <SearchPost {...postProps} communitySrc="https://styles.redditmedia.com/c.png" />,
    )
    expect(container.querySelector('img')?.getAttribute('src')).toContain('c.png')
  })
})

describe('SearchPostRows', () => {
  const rows = (items: ListItem[], now = 1_700_000_000_000 + 5 * 86_400_000, blurNsfw = true) =>
    renderServer(
      <ul>
        <SearchPostRows blurNsfw={blurNsfw} items={items} now={now} />
      </ul>,
    )

  it('lists each post once and leaves out comments', async () => {
    const out = await rows([
      { kind: 'post', post: postView({ id: 'a', title: 'First' }) },
      { kind: 'post', post: postView({ id: 'a', title: 'First again' }) },
      { kind: 'post', post: postView({ id: 'b', title: 'Second' }) },
    ])
    expect(out).toContain('First')
    expect(out).not.toContain('First again')
    expect(out).toContain('Second')
    expect(out).toContain('>5 days ago</time>')
  })

  it('says "just now" for a new post and leaves a hidden score out', async () => {
    const out = await rows(
      [{ kind: 'post', post: postView({ hideScore: true }) }],
      1_700_000_000_000,
    )
    expect(out).toContain('just now')
    expect(out).not.toContain('1.2K')
    expect(out).toContain('12 comments')
  })

  const nsfwPost = () =>
    postView({
      flags: { nsfw: true, spoiler: false, stickied: false, locked: false, archived: false },
      media: { type: 'image', image: imageSet() },
    })

  it('covers a thumbnail of an NSFW post when blurring is on', async () => {
    const out = await rows([{ kind: 'post', post: nsfwPost() }])
    expect(out).toContain('NSFW')
    expect(out).toContain('class="coverFrame"')
    expect(out).toContain('class="scrim"')
    expect(out).toContain('class="warning"')
  })

  it('draws the thumbnail of an NSFW post uncovered when blurring is off', async () => {
    const out = await rows([{ kind: 'post', post: nsfwPost() }], undefined, false)
    expect(out).toContain('NSFW')
    expect(out).toContain('class="thumbnail"')
    expect(out).toContain('<img')
    expect(out).not.toContain('coverFrame')
    expect(out).not.toContain('class="scrim"')
    expect(out).not.toContain('class="warning"')
  })
})

describe('CommunityRow', () => {
  it('shows the name, description, members and Join slot', () => {
    render(
      <CommunityRow
        description="Where people grow ferns"
        href="/r/ferns"
        join={<button type="button">Join</button>}
        members={1500}
        name="ferns"
        src="https://styles.redditmedia.com/f.png"
      />,
    )
    expect(screen.getByRole('link', { name: 'r/ferns' }).getAttribute('href')).toBe('/r/ferns')
    expect(screen.getByText('Where people grow ferns')).toBeTruthy()
    expect(screen.getByText('1.5K members')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join' })).toBeTruthy()
  })

  it('leaves out what it does not have, and keeps a count of zero', () => {
    const { container, rerender } = render(<CommunityRow href="/r/x" name="x" />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelectorAll('p')).toHaveLength(0)
    expect(screen.queryByRole('button')).toBeNull()

    rerender(<CommunityRow color="#ff0000" href="/r/x" members={0} name="x" panel />)
    expect(screen.getByText('0 members')).toBeTruthy()
    expect(container.querySelector('li')?.getAttribute('data-panel')).toBe('true')
    expect(container.querySelector('[style]')?.getAttribute('style')).toContain('color')
  })
})

describe('ProfileAbout', () => {
  it('names the person and shows karma, age, Follow and the bio', () => {
    render(
      <ProfileAbout
        bio={<p>Grows ferns</p>}
        cakeDay="March 3, 2022"
        follow={<button type="button">Follow</button>}
        karma="12.4K"
        karmaDetail="3,100 post karma"
        name="fernfan"
        redditAge="4 y"
      />,
    )
    const about = screen.getByRole('region', { name: 'About' })
    expect(within(about).getByRole('heading', { level: 2, name: 'fernfan' })).toBeTruthy()
    expect(within(about).getByText('12.4K').getAttribute('title')).toBe('3,100 post karma')
    expect(within(about).getByText('Cake day')).not.toBeNull()
    expect(within(about).getByText('March 3, 2022')).not.toBeNull()
    expect(within(about).getByText('4 y').getAttribute('title')).toBeNull()
    expect(within(about).getByRole('button', { name: 'Follow' })).toBeTruthy()
    expect(within(about).getByText('Grows ferns')).toBeTruthy()
  })

  it('shows one fact alone, and no list when it knows none', () => {
    const { container, rerender } = render(<ProfileAbout karma="5" name="a" />)
    expect(screen.getByText('Karma')).toBeTruthy()
    expect(screen.queryByText('Reddit Age')).toBeNull()

    rerender(<ProfileAbout name="a" redditAge="3 mo" />)
    expect(screen.getByText('Reddit Age')).toBeTruthy()
    expect(screen.queryByText('Karma')).toBeNull()
    expect(screen.getByText('3 mo').getAttribute('title')).toBeNull()

    rerender(<ProfileAbout name="a" />)
    expect(container.querySelector('dl')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('ProfileHeader', () => {
  it('shows the picture, or the person icon without one', () => {
    const { container, rerender } = render(
      <ProfileHeader avatar="https://styles.redditmedia.com/a.png" name="fernfan" />,
    )
    expect(container.querySelector('img')?.getAttribute('src')).toContain('a.png')
    expect(screen.getByRole('heading', { level: 1, name: 'fernfan' })).toBeTruthy()
    expect(screen.getByText('u/fernfan')).toBeTruthy()

    rerender(<ProfileHeader avatar={null} name="fernfan" />)
    expect(container.querySelector('img')).toBeNull()
  })

  it('adds the NSFW label and the note when given', () => {
    const { rerender } = render(<ProfileHeader avatar={null} name="gone" />)
    expect(screen.queryByText('NSFW')).toBeNull()
    expect(screen.queryByText('Suspended')).toBeNull()

    rerender(<ProfileHeader avatar={null} name="gone" note="Suspended" nsfw />)
    expect(screen.getByText('NSFW')).toBeTruthy()
    expect(screen.getByText('Suspended')).toBeTruthy()
  })
})

describe('search groups', () => {
  it('links to the full list only when the group has an address', () => {
    const { rerender } = render(
      <SearchPanelGroup title="People">
        <li>row</li>
      </SearchPanelGroup>,
    )
    expect(screen.getByRole('heading', { name: 'People' })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()

    rerender(
      <SearchPanelGroup moreHref="/search?q=a&tab=people" title="People">
        <li>row</li>
      </SearchPanelGroup>,
    )
    expect(screen.getByRole('link', { name: 'See more' }).getAttribute('href')).toBe(
      '/search?q=a&tab=people',
    )

    rerender(
      <SearchPanelGroup moreHref="/x" moreLabel="See more profiles" title="People">
        <li>row</li>
      </SearchPanelGroup>,
    )
    expect(screen.getByRole('link', { name: 'See more profiles' })).toBeTruthy()
  })

  it('leaves out the See more link of a section without an address', () => {
    const { rerender } = render(
      <SearchSection title="Posts">
        <li>row</li>
      </SearchSection>,
    )
    expect(screen.queryByRole('link')).toBeNull()

    rerender(
      <SearchSection moreHref="/search?q=a&tab=posts" title="Posts">
        <li>row</li>
      </SearchSection>,
    )
    expect(screen.getByRole('link', { name: /See more/ }).getAttribute('href')).toBe(
      '/search?q=a&tab=posts',
    )
  })
})

describe('ActivityComment', () => {
  const base = {
    community: { href: '/r/ferns', name: 'ferns' },
    dateTime: '2023-11-14T22:13:20Z',
    permalink: '/r/ferns/comments/abc/t/c1',
    postHref: '/r/ferns/comments/abc/t',
    postTitle: 'Growing ferns',
    time: '2 hr. ago',
  }

  it('reads "commented" with the author linked, and shows the body', () => {
    render(
      <ActivityComment
        {...base}
        author="alice"
        authorHref="/user/alice"
        body={<p>Water weekly</p>}
      />,
    )
    expect(screen.getByRole('link', { name: 'alice' }).getAttribute('href')).toBe('/user/alice')
    expect(screen.getByText(/commented/)).toBeTruthy()
    expect(screen.getByText('Water weekly')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Comment actions' })).toBeNull()
  })

  it('marks OP, moderators, locks and flair for a named author', () => {
    render(
      <ActivityComment
        {...base}
        author="alice"
        distinguished="moderator"
        flair={{
          backgroundColor: null,
          parts: [{ kind: 'text', text: 'Gardener' }],
          textColor: 'dark',
        }}
        locked
        op
      />,
    )
    expect(screen.getByText('OP')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Comment distinguished by moderator' })).toBeTruthy()
    expect(screen.getByText('MOD')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Locked comment' })).toBeTruthy()
    expect(screen.getByText('Gardener')).toBeTruthy()
  })

  it('shows [deleted] without marks or a link for a deleted account', () => {
    render(
      <ActivityComment
        {...base}
        author={null}
        authorHref="/user/x"
        distinguished="admin"
        flair={{
          backgroundColor: null,
          parts: [{ kind: 'text', text: 'Gardener' }],
          textColor: 'dark',
        }}
        op
      />,
    )
    expect(screen.getByText('[deleted]')).toBeTruthy()
    expect(screen.queryByRole('link', { name: '[deleted]' })).toBeNull()
    expect(screen.queryByText('OP')).toBeNull()
    expect(screen.queryByRole('img', { name: /distinguished/ })).toBeNull()
    expect(screen.queryByText('ADMIN')).toBeNull()
    expect(screen.queryByText('Gardener')).toBeNull()
  })

  it('reads "replied to" the person, or "replied" when unknown', () => {
    const { container, rerender } = render(
      <ActivityComment {...base} author="a" reply replyLine={<ReplyLine name="ivydan" />} />,
    )
    expect(container.textContent).toContain('replied to ivydan')

    rerender(<ActivityComment {...base} author="a" reply />)
    expect(container.textContent).toContain('replied')
    expect(container.textContent).not.toContain('replied to')
  })

  it('says why the text is missing and hides the actions of a removed comment', () => {
    const vote = <button type="button">Upvote</button>
    const { rerender } = render(
      <ActivityComment {...base} author="a" removal="deleted" vote={vote} />,
    )
    expect(screen.getByText('Comment deleted by user')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Upvote' })).toBeNull()

    rerender(<ActivityComment {...base} author="a" removal="removed" />)
    expect(screen.getByText('Comment removed')).toBeTruthy()
  })

  it('groups the actions it is given', () => {
    render(
      <ActivityComment
        {...base}
        author="a"
        replyAction={<button type="button">Reply</button>}
        share={<button type="button">Share</button>}
        vote={<button type="button">Upvote</button>}
      />,
    )
    const group = screen.getByRole('group', { name: 'Comment actions' })
    expect(within(group).getByRole('button', { name: 'Reply' })).toBeTruthy()
    expect(within(group).getByRole('button', { name: 'Share' })).toBeTruthy()
    expect(within(group).getByRole('button', { name: 'Upvote' })).toBeTruthy()
  })

  it('shows no community line when the comment has none', () => {
    render(<ActivityComment {...base} author="a" community={undefined} />)
    expect(screen.queryByRole('link', { name: /^r\// })).toBeNull()
    expect(screen.getByRole('link', { name: 'Growing ferns' })).toBeTruthy()
  })
})
