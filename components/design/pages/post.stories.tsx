import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'
import { AppFrame, expectPage, FeedToolbar, PostList } from '@/components/design/story/page-frame'
import { ThreadPage } from '@/components/design/story/page-thread'
import listing from '@/components/feed/listing-feed.module.css'
import { PostStack } from '@/components/islands/post-stack'

const PATH = '/r/DogTraining/comments/abc123/our_black_puppy'

function Post({ over = false, loading = false }: { over?: boolean; loading?: boolean }) {
  if (over) {
    return (
      <AppFrame>
        <PostStack>
          <ThreadPage />
        </PostStack>
        <div className={listing.page}>
          <FeedToolbar />
          <PostList count={2} />
        </div>
      </AppFrame>
    )
  }
  return (
    <AppFrame current={null}>
      {loading ? (
        <>
          <h1 className="visually-hidden">Post</h1>
          <CommentSkeleton />
        </>
      ) : (
        <ThreadPage />
      )}
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Post and comments',
  component: Post,
  parameters: { layout: 'fullscreen', nextjs: { navigation: { pathname: PATH } } },
})

function rectOf(element: Element) {
  return element.getBoundingClientRect()
}

/** The action row, the comment box, the sort row and the comments, in that order, with their gaps. */
async function expectCommentRhythm(page: HTMLElement) {
  const box = page.querySelector('#story-comment')!.closest('form')!
  const row = page.querySelector('#story-comment-sort')!.closest('section > div')!
  const section = box.closest('section')!
  const card = section.previousElementSibling!
  const actions = card.querySelector('button[aria-label^="Share"]')!.closest('footer')!
  const first = section.querySelector('ul article')!
  await expect(getComputedStyle(card, '::after').display).toBe('none')
  await expect(rectOf(box).top - rectOf(actions).bottom).toBeCloseTo(8, 0)
  await expect(rectOf(row).top - rectOf(box).bottom).toBeCloseTo(12, 0)
  await expect(rectOf(first).top - rectOf(row).bottom).toBeCloseTo(16, 0)
}

export const Default = meta.story({
  name: 'Its own page',
  play: async ({ canvas, canvasElement }) => {
    await expectPage(canvasElement)
    await expect(canvas.getByRole('region', { name: 'Comments section' })).toBeVisible()
    await expectCommentRhythm(canvasElement)
  },
})

export const OverFeed = meta.story({
  name: 'Opened over a feed',
  args: { over: true },
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-post-stack]')).not.toBeNull())
    await expectPage(canvasElement)
    await expect(canvas.getByRole('region', { name: 'Comments section' })).toBeVisible()
  },
})

export const Loading = meta.story({
  args: { loading: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
