import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import feedPage from '@/app/(app)/feed-page.module.css'
import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'
import { PageColumns } from '@/components/design/shell/page-columns'
import { SidebarSample } from '@/components/design/story/community-sample'
import { AppFrame, expectPage, FeedToolbar, PostList } from '@/components/design/story/page-frame'
import { ThreadPage } from '@/components/design/story/page-thread'
import listing from '@/components/feed/listing-feed.module.css'
import { PostCardSkeleton } from '@/components/feed/post-card'
import { PostStack } from '@/components/islands/post-stack'
import thread from '@/components/thread/thread.module.css'

const PATH = '/r/DogTraining/comments/abc123/our_black_puppy'

function Post({ over = false, loading = false }: { over?: boolean; loading?: boolean }) {
  const sidebar = <SidebarSample name="DogTraining" />
  if (over) {
    return (
      <AppFrame>
        <PostStack>
          <PageColumns sidebar={sidebar}>
            <ThreadPage />
          </PageColumns>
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
        <PageColumns sidebar={<></>}>
          <div className={feedPage.page}>
            <h1 className="visually-hidden">Post</h1>
            <div className={thread.skeleton}>
              <PostCardSkeleton layout="post" />
              <CommentSkeleton />
            </div>
          </div>
        </PageColumns>
      ) : (
        <PageColumns sidebar={sidebar}>
          <ThreadPage />
        </PageColumns>
      )}
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Post and comments',
  component: Post,
  parameters: { layout: 'fullscreen', nextjs: { navigation: { pathname: PATH } } },
  tags: ['webkit'],
})

function rectOf(element: Element) {
  return element.getBoundingClientRect()
}

/** The sidebar 24px right of the 732px column, or hidden on a phone. */
async function expectSidebar(canvasElement: HTMLElement) {
  const slot = canvasElement.querySelector('[data-page-columns] > :last-child')!
  if (!matchMedia('(width >= 768px)').matches) {
    await expect(slot).not.toBeVisible()
    return
  }
  const column = rectOf(slot.previousElementSibling!)
  await expect(Math.round(rectOf(slot).width)).toBe(316)
  await expect(Math.round(rectOf(slot).left - column.right)).toBe(24)
  await expect(column.width).toBeLessThanOrEqual(732)
  await expect(
    canvasElement.querySelectorAll('aside[aria-label="Community information"] aside'),
  ).toHaveLength(0)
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
    await expectSidebar(canvasElement)
  },
})

export const WithSidebar = meta.story({
  name: 'With a sidebar',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvasElement }) => {
    await expectPage(canvasElement)
    await expectCommentRhythm(canvasElement)
    const aside = canvasElement.querySelector('[data-page-columns] > :last-child')!
    const card = canvasElement.querySelector('article')!
    if (!matchMedia('(width >= 768px)').matches) {
      await expect(aside).not.toBeVisible()
      return
    }
    await expect(Math.round(rectOf(aside).width)).toBe(316)
    await expect(Math.round(rectOf(aside).left - rectOf(card).right)).toBe(24)
    // The title, the comment box and the sort row all start at the column's edge.
    const left = Math.round(rectOf(card).left)
    for (const element of [
      card.querySelector('h1')!,
      canvasElement.querySelector('#story-comment')!.closest('form')!,
      canvasElement.querySelector('#story-comment-sort')!.closest('section > div')!,
    ]) {
      await expect(Math.round(rectOf(element).left)).toBe(left)
    }
  },
})

export const OverFeed = meta.story({
  name: 'Opened over a feed',
  args: { over: true },
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-post-stack]')).not.toBeNull())
    await expectPage(canvasElement)
    await expect(canvas.getByRole('region', { name: 'Comments section' })).toBeVisible()
    await expectSidebar(canvasElement)
  },
})

export const Loading = meta.story({
  args: { loading: true },
  play: async ({ canvasElement }) => {
    await expectPage(canvasElement)
    await expectSidebar(canvasElement)
  },
})
