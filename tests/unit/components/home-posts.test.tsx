import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'
import { imageSet, postView } from '@/tests/helpers/views'

vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))

const { HomePosts } = await import('@/components/feed/home-posts')

const NOW = 1_700_000_000_000 + 3 * 3600_000
const first = postView({ id: 'aaa', fullname: 't3_aaa', title: 'First fern' })
const second = postView({ id: 'bbb', fullname: 't3_bbb', title: 'Second fern' })

const show = (props: Partial<Parameters<typeof HomePosts>[0]> = {}) =>
  renderServer(
    <ol>
      <HomePosts blurNsfw={false} now={NOW} posts={[first, second]} view="card" {...props} />
    </ol>,
  )

describe('HomePosts', () => {
  it('draws each post as a card in a list item that names the post for the feed spot', async () => {
    const out = await show()
    expect(out).toMatch(/<li [^>]*data-fullname="t3_aaa"/)
    expect(out).toMatch(/<li [^>]*data-fullname="t3_bbb"/)
    expect((out.match(/<article/g) ?? []).length).toBe(2)
    expect(out).toContain('First fern')
  })

  it('gives each card a vote pill and a save button', async () => {
    const out = await show()
    expect((out.match(/aria-label="Vote"/g) ?? []).length).toBe(2)
    expect((out.match(/aria-label="Save"/g) ?? []).length).toBe(2)
  })

  it('gives vote and save as forms that post without script, and shows the vote and save the post has', async () => {
    const out = await show({
      posts: [
        postView({ id: 'abc', fullname: 't3_abc', likes: 1, score: 41, saved: true }),
        postView({ id: 'def', fullname: 't3_def', flags: { ...postView().flags, archived: true } }),
      ],
    })
    expect(out.match(/<button[^>]*type="submit" value="1" name="target"/g)).toHaveLength(2)
    expect(out.match(/<button[^>]*type="submit" value="-1" name="target"/g)).toHaveLength(2)
    expect(out.match(/<input type="hidden" name="id" value="t3_(abc|def)"/g)).toHaveLength(4)
    // The vote is pressed; the save button says its state in its name.
    expect(out.match(/<button[^>]*aria-pressed="true"[^>]*>/g)).toHaveLength(1)
    expect(out.match(/<button[^>]*aria-label="Saved"[^>]*>/g)).toHaveLength(1)
    expect(out).toContain('name="saved"')
    expect(out.match(/<button[^>]*disabled=""[^>]*name="target"/g)).toHaveLength(2)
  })

  it('gives each card Share and the options menu, and mounts no report panel up front', async () => {
    const out = await show()
    expect((out.match(/aria-label="Share"/g) ?? []).length).toBe(2)
    expect((out.match(/aria-label="More"/g) ?? []).length).toBe(2)
    expect(out).toContain('id="post-menu-aaa"')
    expect(out).not.toContain('report-aaa')
  })

  it('lets the community link open a hover card, in the card and in the compact row', async () => {
    const link = /<a (?=[^>]*href="\/r\/pics")[^>]*interestfor="hover-card"/
    expect(await show()).toMatch(link)
    const image = { type: 'image' as const, image: imageSet() }
    expect(await show({ posts: [{ ...first, media: image }], view: 'compact' })).toMatch(link)
  })

  it('gives each compact row Share and the options menu too', async () => {
    const image = { type: 'image' as const, image: imageSet() }
    const out = await show({
      posts: [
        { ...first, media: image },
        { ...second, media: image },
      ],
      view: 'compact',
    })
    expect((out.match(/aria-label="Share"/g) ?? []).length).toBe(2)
    expect((out.match(/aria-label="More"/g) ?? []).length).toBe(2)
  })

  it('draws compact rows when the reader chose the compact view', async () => {
    const image = { type: 'image' as const, image: imageSet() }
    const out = await show({
      posts: [{ ...first, media: image }],
      view: 'compact',
    })
    expect(out).toContain('Expand post')
    expect(out).toMatch(/<li [^>]*data-fullname="t3_aaa"/)
  })

  it('shows a post Reddit lists twice once, the first time it appears', async () => {
    const out = await show({ posts: [first, second, first] })
    expect((out.match(/First fern/g) ?? []).length).toBe(1)
    expect(out).toContain('Second fern')
  })

  it('loads the first gallery picture at once only when asked to', async () => {
    const gallery = postView({
      id: 'ggg',
      fullname: 't3_ggg',
      title: 'Gallery',
      media: {
        type: 'gallery',
        items: [
          { media: { type: 'image', image: imageSet() }, caption: null, outboundUrl: null },
          { media: { type: 'image', image: imageSet() }, caption: null, outboundUrl: null },
        ],
      },
    })
    expect(await show({ posts: [gallery], eagerFirst: true })).toContain('fetchPriority="high"')
    expect(await show({ posts: [gallery] })).not.toContain('fetchPriority="high"')
    // Only the first post gets it.
    const later = await show({ posts: [first, gallery], eagerFirst: true })
    expect(later).not.toContain('fetchPriority="high"')
  })
})
