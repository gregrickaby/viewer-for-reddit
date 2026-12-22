import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Comment } from '@/components/design/comments/comment'
import {
  CommentMatch,
  CommentSearchResults,
} from '@/components/design/comments/comment-search-results'
import { CommentThread } from '@/components/design/comments/comment-thread'
import { VoteComment } from '@/components/design/post/vote'

const PAGE = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern'

function match(id: string, author: string, text: string) {
  return (
    <CommentMatch href={`${PAGE}/${id}`} key={id}>
      <Comment
        author={author}
        body={
          <div data-reddit-html="">
            <p>{text}</p>
          </div>
        }
        dateTime="2026-12-20T12:00:00Z"
        depth={0}
        id={id}
        permalink={`${PAGE}/${id}`}
        score={12}
        time="2 days ago"
        vote={<VoteComment count="12" score={12} vote="none" />}
      />
    </CommentMatch>
  )
}

const meta = preview.meta({
  title: 'Organisms/Comment search results',
  component: CommentSearchResults,
  args: { clearHref: `${PAGE}#comments`, query: 'rootbound', count: 2, searched: 200 },
})

/**
 * Two matches, their words marked, each with a link to its place in the thread.
 *
 * @summary comments that match a search
 */
export const Matches = meta.story({
  args: {
    children: (
      <CommentThread label="Matching comments">
        {match('c1', 'fernfan', 'A rootbound fern drinks its pot dry. Go one size up.')}
        {match('c2', 'mossandstone', 'Mine was Rootbound too, and it came back by spring.')}
      </CommentThread>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(
      canvas.getByText('2 comments match "rootbound". Searched the 200 comments loaded here.'),
    ).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Show all comments' })).toHaveAttribute(
      'href',
      `${PAGE}#comments`,
    )
    await expect(canvas.getAllByRole('link', { name: 'View in thread' })[0]).toHaveAttribute(
      'href',
      `${PAGE}/c1`,
    )
    // Marked by ranges, so the comment's HTML is as it was.
    await expect(canvasElement.querySelector('mark')).toBeNull()
    await waitFor(() => expect(CSS.highlights.get('comment-match')?.size).toBe(2))
  },
})

/**
 * Nothing matched: the line says so, with the way back to all comments.
 *
 * @summary a comment search with no matches
 */
export const NoMatches = meta.story({
  name: 'No matches',
  args: { count: 0, query: 'cactus' },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText('No comments match "cactus". Searched the 200 comments loaded here.'),
    ).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Show all comments' })).toBeVisible()
    await expect(canvas.queryByRole('list', { name: 'Matching comments' })).toBeNull()
  },
})
