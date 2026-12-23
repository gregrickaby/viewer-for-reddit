import { CommentSearch } from '@/components/design/comments/comment-search'
import {
  CommentMatch,
  CommentSearchResults,
} from '@/components/design/comments/comment-search-results'
import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'
import { CommentSortRow } from '@/components/design/comments/comment-sort-row'
import { CommentThread, SingleThreadNotice } from '@/components/design/comments/comment-thread'
import { LockedNotice } from '@/components/design/comments/locked-notice'
import { LiveVersionLink } from '@/components/design/post/live-version-link'
import { PostCard } from '@/components/design/post/post-card'
import { SortMenu, type SortOption } from '@/components/design/ui/dropdown-menu'
import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'
import { colorPostFlairs } from '@/components/feed/color-flairs'
import { slotsOf } from '@/components/feed/home-posts'
import { mapPostCard } from '@/components/feed/map-post-card'
import { PostCardSkeleton } from '@/components/feed/post-card'
import { readFailure } from '@/components/feed/read-failure'
import { CommentBox } from '@/components/islands/comment-box'
import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import { LiveBody, LiveComments, LiveCount, LiveThread } from '@/components/islands/live-thread'
import { PendingMedia } from '@/components/islands/pending-media'
import { PostCardHost } from '@/components/islands/post-card-host'
import { Pulled } from '@/components/islands/pulled'
import { RememberPost } from '@/components/islands/remember-post'
import { ThreadBackLink } from '@/components/islands/thread-back-link'
import { ThreadSummary } from '@/components/islands/thread-summary'
import { TranslateButton } from '@/components/islands/translate-button'
import type { RevealReason } from '@/components/media/media-reveal'
import { ContentReveal } from '@/components/motion/transitions'
import { getUsername } from '@/lib/auth/session'
import { matchText } from '@/lib/format'
import { loadAvatars } from '@/lib/reddit/avatars'
import { searchComments } from '@/lib/reddit/comment-search'
import { readerTag } from '@/lib/reddit/recent'
import { getThread } from '@/lib/reddit/thread'
import { bodyHashOf, cursorFromTree, WATCH_WINDOW_SECONDS } from '@/lib/reddit/thread-live'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import { countSummarizable } from '@/lib/thread-summary'
import {
  COMMENT_SORTS,
  parseThreadQuery,
  samePostHref,
  threadSortHref,
  type CommentSort,
  type ThreadQuery,
} from '@/lib/url-state'
import type { CommentNode, PostView, ThreadView } from '@/lib/view-models'

import { AuthorAvatar } from './author-avatar'
import { CommentTree, ThreadComment } from './comment-tree'
import { bodyReveal, PostBodyText } from './post-body'
import { pendingKind } from './post-media'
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

/** The writers of those comments. */
function commentAuthors(nodes: CommentNode[]): Array<string | null | undefined> {
  return nodes.flatMap((node) =>
    node.kind === 'comment' ? [node.comment.authorId, ...commentAuthors(node.replies)] : [],
  )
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
  const pending = pendingKind(post, now)
  const translate = post.removal ? null : (
    <div className={styles.translate}>
      <TranslateButton fullname={post.fullname} />
    </div>
  )
  const back = (
    <nav aria-label="Breadcrumb">
      <ThreadBackLink postId={post.id} subreddit={post.subreddit} />
    </nav>
  )
  return (
    <PostCardHost back={back} fullname={post.fullname} id={post.id}>
      <PostCard
        {...props}
        author={{
          href: post.author ? `/user/${post.author}` : null,
          name: post.author ?? '[deleted]',
          flair: post.authorFlair,
        }}
        back={back}
        body={
          // A watched post may gain text, so it keeps a place for it. Not a spoiler's, which
          // would draw its cover over nothing.
          post.removal ||
          (!post.body &&
            !post.liveUrl &&
            !pending &&
            (!watching || post.flags.spoiler)) ? undefined : (
            <>
              {post.liveUrl ? <LiveVersionLink href={post.liveUrl} /> : null}
              {pending ? <PendingMedia id={post.id} key={post.id} kind={pending} /> : null}
              <LiveBody>
                {post.body ? <PostBodyText html={post.body} reveal={reveal} /> : null}
              </LiveBody>
              {post.body ? translate : null}
            </>
          )
        }
        layout="post"
        // Outside `body`, which a spoiler's cover would hide with no text behind it.
        translate={post.body ? undefined : translate}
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
    search: { sort: query.sort ?? undefined, more: query.more.join(','), q: query.q },
  } as const
  const me = await getUsername()
  return (
    <>
      {me ? (
        <RememberPost
          community={thread.post.subredditId}
          id={thread.post.id}
          reader={readerTag(me)}
        />
      ) : null}
      <Pulled request={request}>{await drawThread(thread, query)}</Pulled>
    </>
  )
}

/** The post and comments from one read: the page draws them, and so does a pull to refresh. */
export async function drawThread(thread: ThreadView, query: ThreadQuery) {
  const [{ blurNsfw }, now, me] = await Promise.all([getSettings(), requestTime(), getUsername()])
  const { comments, focusCommentId, sort: current } = thread
  // From the widgets the sidebar beside the post saved or is reading: never a read of its own.
  const [post = thread.post] = await colorPostFlairs([thread.post], thread.post.subreddit)
  const defaultSort = post.suggestedSort ?? 'confidence'
  const readOnly = post.flags.locked || post.flags.archived
  const threadBase = focusCommentId ? `${post.permalink}/${focusCommentId}` : post.permalink
  // New comments only make sense in the order they arrive, and only on a thread still moving.
  const live = current === 'new' && !focusCommentId
  // A search shows only what it matched, so nothing new streams in while it is on.
  const { q } = query
  const watching = live && !q && !readOnly && now / 1000 - post.createdUtc < WATCH_WINDOW_SECONDS
  const found = q ? searchComments(comments, q) : null
  const allHref = `${samePostHref(post.permalink, current)}#comments`

  const sortOptions: SortOption<CommentSort>[] = COMMENT_SORTS.map((sort) => ({
    ...SORTS[sort],
    hint: <LinkPendingHint />,
    href:
      sort === current
        ? threadSortHref(threadBase, sort, defaultSort, q)
        : samePostHref(threadBase, sort, q),
    value: sort,
  }))
  const reveal = bodyReveal(post, blurNsfw)
  const avatars = await loadAvatars(commentAuthors(comments))

  const content = (
    <>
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

        {readOnly || !me ? null : <CommentBox label="Comment" me={me} parent={post.fullname} />}

        <CommentSortRow>
          <SortMenu current={current} id={`comment-sort-${post.id}`} options={sortOptions} />
          <CommentSearch
            action={`${post.permalink}#comments`}
            clearHref={allHref}
            fields={current === defaultSort ? undefined : { sort: current }}
            status={found ? matchText(q!, found.matches.length) : ''}
            value={q}
          />
          {/* A summary reads the comments on the page, which a search cuts down to its matches.
              A new sort or an expanded reply list changes them too. */}
          {found ? null : (
            <ThreadSummary
              commentCount={countSummarizable(comments)}
              key={[current, ...query.more].join(':')}
              postId={post.id}
              title={post.title}
            />
          )}
        </CommentSortRow>

        {live && !found ? <LiveComments rendered={commentIds(comments)} /> : null}

        <ContentReveal contentKey={current}>
          <div className={styles.tree}>
            {found ? (
              <CommentSearchResults
                clearHref={allHref}
                count={found.matches.length}
                query={q!}
                searched={found.searched}
              >
                <CommentThread label="Matching comments">
                  {found.matches.map((comment) => (
                    <CommentMatch href={comment.permalink} key={comment.id}>
                      <ThreadComment
                        avatar={
                          comment.authorId ? (
                            <AuthorAvatar
                              avatars={avatars}
                              blurNsfw={blurNsfw}
                              id={comment.authorId}
                            />
                          ) : undefined
                        }
                        comment={{ ...comment, flags: { ...comment.flags, collapsed: false } }}
                        depth={0}
                        linked={false}
                        me={me ?? ''}
                        now={now}
                        readOnly={readOnly}
                      />
                    </CommentMatch>
                  ))}
                </CommentThread>
              </CommentSearchResults>
            ) : comments.length > 0 ? (
              <CommentTree
                ctx={{
                  postPath: post.permalink,
                  threadBase,
                  query,
                  now,
                  me: me ?? '',
                  readOnly,
                  focusCommentId,
                  avatars,
                  blurNsfw,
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
      awaitsMedia={pendingKind(post, now) !== null}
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
      <PostCardSkeleton layout="post" />
      <CommentSkeleton />
    </div>
  )
}
