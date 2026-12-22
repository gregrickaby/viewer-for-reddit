import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'
import { CommentSortRow } from '@/components/design/comments/comment-sort-row'
import { SingleThreadNotice } from '@/components/design/comments/comment-thread'
import { LockedNotice } from '@/components/design/comments/locked-notice'
import { PostCard } from '@/components/design/post/post-card'
import { SortMenu, type SortOption } from '@/components/design/ui/dropdown-menu'
import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'
import { mapPostCard, type PostCardSlots } from '@/components/feed/map-post-card'
import { PostCardSkeleton } from '@/components/feed/post-card'
import { readFailure } from '@/components/feed/read-failure'
import { CommentBox } from '@/components/islands/comment-box'
import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import { LiveBody, LiveComments, LiveCount, LiveThread } from '@/components/islands/live-thread'
import { PostCardHost } from '@/components/islands/post-card-host'
import { PostMenu } from '@/components/islands/post-menu'
import { Pulled } from '@/components/islands/pulled'
import { Save } from '@/components/islands/save'
import { Share } from '@/components/islands/share'
import { ThreadBackLink } from '@/components/islands/thread-back-link'
import { ThreadSummary } from '@/components/islands/thread-summary'
import { TranslateButton } from '@/components/islands/translate-button'
import { Vote } from '@/components/islands/vote'
import type { RevealReason } from '@/components/media/media-reveal'
import { ContentReveal } from '@/components/motion/transitions'
import { getUsername } from '@/lib/auth/session'
import { getThread } from '@/lib/reddit/thread'
import { bodyHashOf, cursorFromTree, WATCH_WINDOW_SECONDS } from '@/lib/reddit/thread-live'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import { countSummarizable } from '@/lib/thread-summary'
import {
  COMMENT_SORTS,
  parseThreadQuery,
  threadSortHref,
  type CommentSort,
  type ThreadQuery,
} from '@/lib/url-state'
import type { CommentNode, PostView, ThreadView } from '@/lib/view-models'

import { CommentTree } from './comment-tree'
import { bodyReveal, PostBodyText } from './post-body'
import styles from './thread.module.css'

const SORTS: Record<CommentSort, Pick<SortOption, 'label' | 'icon'>> = {
  confidence: { label: 'Best', icon: 'best' },
  top: { label: 'Top', icon: 'top' },
  new: { label: 'New', icon: 'new' },
  controversial: { label: 'Controversial', icon: 'controversial' },
  old: { label: 'Old', icon: 'archive' },
  qa: { label: 'Q&A', icon: 'author' },
}

/** Every comment the page draws, replies included. */
function commentIds(nodes: CommentNode[]): string[] {
  return nodes.flatMap((node) =>
    node.kind === 'comment' ? [node.comment.id, ...commentIds(node.replies)] : [],
  )
}

/** The post card's controls, as the feeds wire them. */
function slotsOf(post: PostView): PostCardSlots {
  return {
    more: (
      <PostMenu
        fullname={post.fullname}
        id={post.id}
        permalink={post.permalink}
        removal={post.removal}
      />
    ),
    save: <Save fullname={post.fullname} key={String(post.saved)} saved={post.saved} />,
    share: <Share permalink={post.permalink} title={post.title} />,
    vote: (
      <Vote
        disabled={post.flags.archived}
        fullname={post.fullname}
        hideScore={post.hideScore}
        key={`${post.likes}:${post.score}`}
        likes={post.likes}
        score={post.score}
      />
    ),
  }
}

/** The post on its own page: the card, with the text it owns kept and the rest drawn under it. */
function PostPageCard({
  post,
  blurNsfw,
  now,
  reveal,
  watching,
}: {
  post: PostView
  blurNsfw: boolean
  now: number
  reveal: RevealReason
  watching: boolean
}) {
  const card = mapPostCard(post, {
    blurNsfw,
    layout: 'post',
    now,
    priority: true,
    slots: slotsOf(post),
  })
  const props = card.kind === 'text' ? { ...card, preview: undefined } : card
  return (
    <PostCardHost fullname={post.fullname} id={post.id}>
      <PostCard
        {...props}
        author={{
          href: post.author ? `/user/${post.author}` : null,
          name: post.author ?? '[deleted]',
        }}
        body={
          // A watched post may gain text, so it keeps a place for it. Not a spoiler's, which
          // would draw its cover over nothing.
          post.removal || (!post.body && (!watching || post.flags.spoiler)) ? undefined : (
            <>
              <LiveBody>
                {post.body ? <PostBodyText html={post.body} reveal={reveal} /> : null}
              </LiveBody>
              {post.body ? (
                <div className={styles.translate}>
                  <TranslateButton fullname={post.fullname} />
                </div>
              ) : null}
            </>
          )
        }
        layout="post"
      />
    </PostCardHost>
  )
}

interface ThreadSectionProps {
  params: Promise<{ subreddit: string; id: string; rest?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * The post and its comments. One Reddit call feeds
 * both, so they share one Suspense boundary.
 */
export async function ThreadSection({ params, searchParams }: ThreadSectionProps) {
  const [{ id, rest }, search] = await Promise.all([params, searchParams])
  const query = parseThreadQuery(search)

  let thread: ThreadView
  try {
    thread = await getThread({ id, query, focusCommentId: rest?.[1] ?? null })
  } catch (error) {
    return readFailure(error)
  }
  const request = {
    type: 'thread',
    id,
    focus: thread.focusCommentId,
    search: { sort: query.sort ?? undefined, more: query.more.join(',') },
  } as const
  return <Pulled request={request}>{await drawThread(thread, query)}</Pulled>
}

/** The post and comments from one read: the page draws them, and so does a pull to refresh. */
export async function drawThread(thread: ThreadView, query: ThreadQuery) {
  const [{ blurNsfw }, now, me] = await Promise.all([getSettings(), requestTime(), getUsername()])
  const { post, comments, focusCommentId, sort: current } = thread
  const defaultSort = post.suggestedSort ?? 'confidence'
  const readOnly = post.flags.locked || post.flags.archived
  const threadBase = focusCommentId ? `${post.permalink}/${focusCommentId}` : post.permalink
  // New comments only make sense in the order they arrive, and only on a thread still moving.
  const live = current === 'new' && !focusCommentId
  const watching = live && !readOnly && now / 1000 - post.createdUtc < WATCH_WINDOW_SECONDS

  const sortOptions: SortOption<CommentSort>[] = COMMENT_SORTS.map((sort) => ({
    ...SORTS[sort],
    hint: <LinkPendingHint />,
    href: threadSortHref(threadBase, sort, defaultSort),
    value: sort,
  }))
  const reveal = bodyReveal(post, blurNsfw)

  const content = (
    <>
      <nav aria-label="Breadcrumb">
        <ThreadBackLink postId={post.id} subreddit={post.subreddit} />
      </nav>

      <PostPageCard blurNsfw={blurNsfw} now={now} post={post} reveal={reveal} watching={watching} />

      {post.flags.locked ? (
        <LockedNotice />
      ) : post.flags.archived ? (
        <Notice>
          <Icon name="archive" size={24} />
          This thread is archived. New comments and votes can&apos;t be posted.
        </Notice>
      ) : null}

      {focusCommentId ? <SingleThreadNotice href={post.permalink} prefetch={false} /> : null}

      <section aria-labelledby="comments-heading" className={styles.comments} id="comments">
        <h2 className="visually-hidden" id="comments-heading">
          <LiveCount initial={post.numComments} noun="comment" />
        </h2>

        <CommentSortRow>
          <SortMenu current={current} id={`comment-sort-${post.id}`} options={sortOptions} />
        </CommentSortRow>

        {/* A new sort or an expanded reply list changes the comments a summary read. */}
        <ThreadSummary
          commentCount={countSummarizable(comments)}
          key={[current, ...query.more].join(':')}
          postId={post.id}
          title={post.title}
        />

        {readOnly || !me ? null : <CommentBox label="Comment" me={me} parent={post.fullname} />}

        {live ? <LiveComments rendered={commentIds(comments)} /> : null}

        <ContentReveal contentKey={current}>
          <div className={styles.tree}>
            {comments.length > 0 ? (
              <CommentTree
                ctx={{
                  postPath: post.permalink,
                  threadBase,
                  query,
                  now,
                  me: me ?? '',
                  readOnly,
                  focusCommentId,
                }}
                nodes={comments}
              />
            ) : (
              <p className={styles.empty}>No comments yet. Start the conversation.</p>
            )}
          </div>
        </ContentReveal>
      </section>
    </>
  )

  // The same element whether or not it is watched, so a refresh that finds the thread locked
  // or grown old remounts nothing under it. A change of order starts afresh.
  return (
    <LiveThread
      bodyHash={bodyHashOf(post.body)}
      cursor={cursorFromTree(comments)}
      id={post.id}
      key={live ? 'live' : 'still'}
      me={me ?? ''}
      watching={watching}
    >
      {content}
    </LiveThread>
  )
}

export function ThreadSkeleton() {
  return (
    <div className={styles.skeleton}>
      <span aria-hidden="true" className={`skeleton ${styles.breadcrumbSkeleton}`} />
      <PostCardSkeleton />
      <CommentSkeleton />
    </div>
  )
}
