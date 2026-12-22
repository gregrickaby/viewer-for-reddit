import { isValidElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { CommentNode, CommentView, ThreadView } from '@/lib/view-models'
import { postView } from '@/tests/helpers/views'

vi.mock('@/lib/settings', () => ({ getSettings: async () => ({ blurNsfw: false }) }))
vi.mock('@/lib/request-time', () => ({ requestTime: async () => 1_700_000_600_000 }))
vi.mock('@/lib/auth/session', () => ({ getUsername: async () => 'me', requireAuth: vi.fn() }))
vi.mock('@/lib/reddit/thread', () => ({ getThread: vi.fn() }))

const { drawThread } = await import('@/components/thread/thread-section')
const { LiveComments } = await import('@/components/islands/live-thread')

/** The props the drawn tree gives `LiveComments`. */
function liveProps(node: ReactNode): { rendered: string[] } | undefined {
  if (Array.isArray(node)) return node.map(liveProps).find(Boolean)
  if (!isValidElement<{ children?: ReactNode; rendered: string[] }>(node)) return undefined
  return node.type === LiveComments ? node.props : liveProps(node.props.children)
}

const comment = (id: string, replies: CommentNode[] = []): CommentNode => ({
  kind: 'comment',
  comment: { id } as CommentView,
  replies,
})

describe('a watched thread as it is drawn', () => {
  it('tells the stream every comment it draws, replies included', async () => {
    const thread: ThreadView = {
      post: postView({ createdUtc: 1_700_000_000 }),
      sort: 'new',
      focusCommentId: null,
      comments: [comment('a', [comment('b', [comment('c')])]), comment('d')],
    }
    const tree = await drawThread(thread, { sort: 'new', more: [] })
    expect(liveProps(tree)?.rendered).toEqual(['a', 'b', 'c', 'd'])
  })
})
