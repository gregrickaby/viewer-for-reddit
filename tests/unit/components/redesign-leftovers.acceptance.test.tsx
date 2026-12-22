// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommentView, MultiView, PostView, ThreadView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, imageSet, multiView, postView } from '@/tests/helpers/views'

const world = { thread: null as ThreadView | null, multis: [] as MultiView[] }

vi.mock('@/lib/reddit/thread', () => ({ getThread: vi.fn(async () => world.thread!) }))
vi.mock('@/lib/reddit/reads', () => ({
  getFeed: vi.fn(async () => ({ items: [], after: null, before: null })),
  getMyMultis: vi.fn(async () => world.multis),
  getMySubscriptions: vi.fn(async () =>
    [
      { name: 'afterdark', nsfw: true },
      { name: 'gardening', nsfw: false },
    ].map((community) => ({
      ...community,
      kind: 'community',
      icon: `https://styles.redditmedia.com/${community.name}.png`,
    })),
  ),
}))
vi.mock('@/lib/reddit/posting', () => ({
  getPostingCommunity: vi.fn(async (name: string) => ({
    name,
    title: name,
    icon: `https://styles.redditmedia.com/${name}.png`,
    nsfw: name === 'afterdark',
    blocked: null,
    links: true,
    body: 'optional',
    spoilers: true,
  })),
  getPostingRules: vi.fn(async () => []),
}))
vi.mock('@/lib/reddit/recent', () => ({ readerTag: (name: string) => `tag-${name}` }))
vi.mock('@/lib/reddit/reply-targets', () => ({
  getReplyTargets: vi.fn(async () => new Map<string, string>()),
}))
vi.mock('@/lib/auth/session', () => ({
  getUsername: vi.fn(async () => 'spez'),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: true, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('@/app/actions/comments', () => ({
  postComment: vi.fn(),
  editComment: vi.fn(),
  deleteThing: vi.fn(),
  deleteCommentForm: vi.fn(),
}))
vi.mock('@/app/actions/thread-live', () => ({ pollThreadLive: vi.fn(), pollPostMedia: vi.fn() }))
vi.mock('@/app/actions/submit', () => ({ createPost: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
// The island renders nothing on the server, so a mark stands where it is drawn.
vi.mock('@/components/islands/translate-button', () => ({
  TranslateButton: ({ fullname }: { fullname: string }) => <i data-translate-for={fullname} />,
}))
vi.mock('@/components/islands/thread-summary', () => ({ ThreadSummary: () => null }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/r/pics/comments/abc/a_post',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))

const { ThreadSection } = await import('@/components/thread/thread-section')
const { ActivityItems } = await import('@/components/feed/activity-list')
const { SearchPostRows } = await import('@/components/search/search-rows')
const { SubmitTo } = await import('@/components/submit/submit-screen')
const { default: OwnMultiPage } = await import('@/app/(app)/m/[multi]/page')
const { SignOutScreen } = await import('@/components/site/sign-out-screen')

const parse = (out: string) => new DOMParser().parseFromString(out, 'text/html')

beforeEach(() => {
  world.thread = null
  world.multis = []
})

describe('the post page', () => {
  const draw = async (post: PostView) => {
    world.thread = { post, sort: 'confidence', comments: [], focusCommentId: null }
    const page = parse(
      await renderServer(
        <ThreadSection
          params={Promise.resolve({ subreddit: 'pics', id: 'abc' })}
          searchParams={Promise.resolve({})}
        />,
      ),
    )
    return {
      title: page.querySelector('h1'),
      buttons: page.querySelectorAll('[data-translate-for="t3_abc"]'),
    }
  }

  it('offers to translate the title of a live post that has no body text', async () => {
    const link = {
      type: 'link' as const,
      url: 'https://example.com/story',
      domain: 'example.com',
      thumbnail: imageSet(),
    }
    for (const media of [link, { type: 'image' as const, image: imageSet() }]) {
      const { title, buttons } = await draw(postView({ media }))
      expect(title?.textContent, `${media.type} heading`).toBe('A post')
      expect(title?.hasAttribute('data-translate'), `${media.type} title`).toBe(true)
      expect(buttons, `${media.type} button`).toHaveLength(1)
      expect(buttons[0]!.closest('article')?.contains(title!), media.type).toBe(true)
    }
    const removed = await draw(postView({ removal: 'removed' }))
    expect(removed.buttons).toHaveLength(0)
  })
})

describe('the saved list', () => {
  const comment = (overrides: Partial<CommentView>): CommentView => ({
    id: 'c1',
    fullname: 't1_c1',
    postFullname: 't3_abc',
    parentFullname: 't3_abc',
    author: 'alice',
    body: html('<p>Water them weekly</p>'),
    createdUtc: 1_700_000_000,
    editedUtc: null,
    score: 5,
    scoreHidden: false,
    likes: 0,
    saved: true,
    flags: {
      stickied: false,
      locked: false,
      archived: false,
      isSubmitter: false,
      collapsed: false,
    },
    distinguished: null,
    removal: null,
    flair: null,
    permalink: '/r/pics/comments/abc/a_post/c1/',
    depth: 0,
    context: null,
    mine: false,
    bodyMarkdown: null,
    ...overrides,
  })

  /** What the row's controls offer for the saved state, and what their form would send. */
  const offer = async (overrides: Partial<CommentView>) => {
    const page = parse(
      await renderServer(
        <ol>
          <ActivityItems
            blurNsfw={false}
            items={[{ kind: 'comment', comment: comment(overrides) }]}
            now={1_700_003_600_000}
            view="card"
          />
        </ol>,
      ),
    )
    const remove = [...page.querySelectorAll('button')].find(
      (button) => button.textContent === 'Remove from saved',
    )
    return {
      remove: remove !== undefined,
      sends: remove?.form?.querySelector<HTMLInputElement>('input[name="saved"]')?.value,
      saveFields: page.querySelectorAll('input[name="saved"]').length,
    }
  }

  it('can still remove a saved comment that is gone', async () => {
    expect(await offer({})).toMatchObject({ remove: true, sends: 'false' })
    for (const removal of ['deleted', 'removed'] as const) {
      const body = null
      expect(await offer({ removal, body }), removal).toMatchObject({
        remove: true,
        sends: 'false',
      })
      expect(await offer({ removal, body, saved: false }), `unsaved ${removal}`).toMatchObject({
        remove: false,
        saveFields: 0,
      })
    }
  })
})

describe('search results', () => {
  const thumbnails = async (removal: PostView['removal']) => {
    const post = postView({
      removal,
      media: {
        type: 'link',
        url: 'https://example.com/story',
        domain: 'example.com',
        thumbnail: imageSet(),
      },
    })
    const page = parse(
      await renderServer(
        <ul>
          <SearchPostRows
            blurNsfw={false}
            items={[{ kind: 'post', post }]}
            now={1_700_003_600_000}
          />
        </ul>,
      ),
    )
    return [...page.querySelectorAll('img')].filter((img) =>
      /(i|preview)\.redd\.it\/a\.jpg/.test(img.getAttribute('src') ?? ''),
    )
  }

  it('shows the thumbnail of a link post, and none once it is removed', async () => {
    expect(await thumbnails(null)).toHaveLength(1)
    expect(await thumbnails('removed')).toHaveLength(0)
  })
})

describe('the create-post page with NSFW blurring on', () => {
  const draw = async (name: string) => {
    const page = parse(await renderServer(await SubmitTo({ name })))
    const blurred = (selector: string) => {
      const picture = page.querySelector(`${selector} img`)
      expect(picture, selector).not.toBeNull()
      return picture!.closest('.blurred') !== null
    }
    return {
      selected: () => blurred('button[popovertarget="submit-community"]'),
      listed: (community: string) => blurred(`a[href="/r/${community}/submit"]`),
    }
  }

  it("blurs an NSFW community's picture in the list and on the selected community", async () => {
    const nsfw = await draw('afterdark')
    expect(nsfw.listed('afterdark'), 'listed').toBe(true)
    expect(nsfw.selected(), 'selected').toBe(true)
    expect(nsfw.listed('gardening')).toBe(false)
    expect((await draw('gardening')).selected()).toBe(false)
  })
})

describe('a custom feed of people', () => {
  it('counts them as people, not communities', async () => {
    world.multis = [
      multiView({ owner: 'spez', subreddits: ['u_fern', 'u_moss', 'u_ivy'], canEdit: true }),
    ]
    const page = parse(
      await renderServer(
        <OwnMultiPage
          params={Promise.resolve({ multi: 'news' })}
          searchParams={Promise.resolve({})}
        />,
      ),
    )
    expect(page.body.textContent).toContain('3 people')
    expect(page.body.textContent).not.toContain('3 communities')
  })
})

describe('the sign-out page', () => {
  it('writes its question with a straight apostrophe', async () => {
    const page = parse(await renderServer(<SignOutScreen action={async () => {}} />))
    expect(page.body.textContent).toContain("You're about to sign out")
  })
})
