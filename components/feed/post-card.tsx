/* oxlint-disable nextjs/no-img-element -- Reddit already serves resized renditions; see post-media.tsx. */
import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { CopyMarkdown } from '@/components/islands/copy-markdown'
import { LiveBody, LiveCount } from '@/components/islands/live-thread'
import { SaveButton } from '@/components/islands/save-button'
import { TranslateButton } from '@/components/islands/translate-button'
import { VoteButtons } from '@/components/islands/vote-buttons'
import { MediaReveal, PostMedia, type RevealReason } from '@/components/media/post-media'
import { RedditHtml } from '@/components/reddit-html'
import { ChainIcon } from '@/components/ui/chain-icon'
import { ExternalIcon } from '@/components/ui/external-icon'
import { FlairText } from '@/components/ui/flair-text'
import { absoluteTime, compactNumber, isoTime, timeAgo } from '@/lib/format'
import { HOVER_CARD_ID } from '@/lib/hover-card'
import { hasInlineMedia, stripInlineMedia } from '@/lib/media/inline'
import type { Layout } from '@/lib/settings'
import type { ImageSet, PostMedia as PostMediaView, PostView, SafeHtml } from '@/lib/view-models'

import styles from './post-card.module.css'
import { SubredditAvatar } from './subreddit-avatar'

/** Self text longer than this gets a "Read more" (the clamp is ~12 lines). */
const EXCERPT_CHARS = 900

export interface PostCardProps {
  post: PostView
  /** Omitted on the subreddit's own page. */
  showSubreddit: boolean
  /** `detail` is the post page: an h1 title, the full body, and comments below. */
  variant?: 'feed' | 'detail'
  blurNsfw: boolean
  /** Request time, for relative ages. */
  now: number
  /** Compact feeds get their own markup: a thumbnail instead of the media. */
  layout?: Layout
}

/** Why a post's media waits behind a "Show", if it does. */
export function revealReason(post: PostView, blurNsfw: boolean): RevealReason {
  return post.flags.spoiler ? 'spoiler' : post.flags.nsfw && blurNsfw ? 'nsfw' : null
}

/** A feed item. A Server Component; only voting and saving hydrate. */
export function PostCard({
  post,
  showSubreddit,
  blurNsfw,
  now,
  variant = 'feed',
  layout = 'full-bleed',
}: PostCardProps) {
  const detail = variant === 'detail'
  const titleId = `post-${post.id}-title`
  const reveal = revealReason(post, blurNsfw)

  if (layout === 'compact' && !detail) {
    return <CompactCard now={now} post={post} reveal={reveal} showSubreddit={showSubreddit} />
  }

  return (
    <article
      aria-labelledby={titleId}
      className={detail ? styles.card : `${styles.card} ${styles.interactive}`}
    >
      <div className={styles.votes}>
        <Votes post={post} />
      </div>

      <div className={styles.body}>
        <PostMeta now={now} post={post} showSubreddit={showSubreddit} />

        {detail ? (
          <h1 className={`${styles.title} ${styles.detailTitle}`} data-translate="" id={titleId}>
            {post.title}
          </h1>
        ) : (
          <FeedTitle id={titleId} post={post} />
        )}

        <PostNotes post={post} />

        <PostMedia
          layout={layout}
          media={post.media}
          postId={post.id}
          reveal={reveal}
          title={post.title}
        />

        {post.body ? (
          detail ? (
            <LiveBody>
              <PostBody excerpt={false} html={post.body} reveal={reveal} />
            </LiveBody>
          ) : (
            <PostBody excerpt html={post.body} reveal={reveal} />
          )
        ) : null}

        <PostActions detail={detail} post={post} />
      </div>
    </article>
  )
}

/**
 * Compact's row: meta, title, and a two-line excerpt beside a 72px thumbnail,
 * with the votes in the action row. Only the thumbnail's small rendition loads;
 * full media, players, and the reveal wait for the post page.
 */
function CompactCard({
  post,
  showSubreddit,
  now,
  reveal,
}: {
  post: PostView
  showSubreddit: boolean
  now: number
  reveal: RevealReason
}) {
  const titleId = `post-${post.id}-title`
  const media = post.media
  return (
    <article
      aria-labelledby={titleId}
      className={`${styles.card} ${styles.compact} ${styles.interactive}`}
    >
      <div className={styles.compactMain}>
        <PostMeta now={now} post={post} showSubreddit={showSubreddit} />
        <FeedTitle id={titleId} post={post} />
        {media.type === 'link' ? (
          <a
            className={styles.linkLine}
            href={media.url}
            rel="noopener noreferrer nofollow ugc"
            target="_blank"
          >
            <span className={styles.linkDomain}>{media.domain}</span>
            <span className={styles.linkUrl}>{media.url}</span>
          </a>
        ) : null}
        <PostNotes post={post} />
        {post.body ? (
          <div className={styles.compactExcerpt}>
            <RedditHtml html={stripInlineMedia(post.body)} />
          </div>
        ) : null}
      </div>

      {media.type === 'none' ? null : (
        <PostThumb media={media} permalink={post.permalink} reveal={reveal} />
      )}

      <PostActions detail={false} leading={<Votes post={post} />} post={post} />
    </article>
  )
}

function Votes({ post }: { post: PostView }) {
  return (
    <VoteButtons
      disabled={post.flags.archived}
      fullname={post.fullname}
      hideScore={post.hideScore}
      key={`${post.likes}:${post.score}`}
      likes={post.likes}
      noun="post"
      score={post.score}
    />
  )
}

function PostMeta({
  post,
  showSubreddit,
  now,
}: {
  post: PostView
  showSubreddit: boolean
  now: number
}) {
  return (
    <p className={styles.meta}>
      {showSubreddit ? (
        <Link
          className={styles.subreddit}
          href={`/r/${post.subreddit}` as Route}
          interestfor={HOVER_CARD_ID}
          transitionTypes={['nav-forward']}
        >
          <SubredditAvatar
            color={post.subredditColor}
            icon={post.subredditIcon}
            name={post.subreddit}
          />
          r/{post.subreddit}
        </Link>
      ) : null}
      <span>
        {post.author ? (
          <Link
            href={`/user/${post.author}` as Route}
            interestfor={HOVER_CARD_ID}
            transitionTypes={['nav-forward']}
          >
            u/{post.author}
          </Link>
        ) : (
          '[deleted]'
        )}
      </span>
      <time dateTime={isoTime(post.createdUtc)} title={absoluteTime(post.createdUtc)}>
        {timeAgo(post.createdUtc, now)}
      </time>
      {post.distinguished ? (
        <span className={styles.mod}>{post.distinguished === 'admin' ? 'Admin' : 'Mod'}</span>
      ) : null}
      {post.flags.stickied ? <span className={styles.badge}>Pinned</span> : null}
      {post.flags.locked ? <span className={styles.badge}>Locked</span> : null}
      {post.flags.nsfw ? <span className={styles.nsfw}>NSFW</span> : null}
      {post.flags.spoiler ? <span className={styles.spoiler}>Spoiler</span> : null}
      {post.flair ? (
        <span
          className={styles.flair}
          data-text={post.flair.backgroundColor ? post.flair.textColor : undefined}
          style={
            post.flair.backgroundColor ? { backgroundColor: post.flair.backgroundColor } : undefined
          }
        >
          <FlairText flair={post.flair} />
        </span>
      ) : null}
    </p>
  )
}

function FeedTitle({ post, id }: { post: PostView; id: string }) {
  return (
    <h2 className={styles.title} id={id}>
      <Link href={post.permalink as Route} transitionTypes={['nav-forward']}>
        {post.title}
      </Link>
    </h2>
  )
}

/** Crosspost credit and removal notes. */
function PostNotes({ post }: { post: PostView }) {
  return (
    <>
      {post.crosspostFrom ? (
        <p className={styles.crosspost}>
          Crossposted from{' '}
          <Link href={post.crosspostFrom.permalink as Route} transitionTypes={['nav-forward']}>
            r/{post.crosspostFrom.subreddit}
          </Link>
        </p>
      ) : null}

      {post.removal ? (
        <p className={styles.removed}>
          {post.removal === 'deleted' ? 'Deleted by its author.' : 'Removed.'}
        </p>
      ) : null}
    </>
  )
}

function PostActions({
  post,
  detail,
  leading,
}: {
  post: PostView
  detail: boolean
  /** Compact puts the votes at the start of this row. */
  leading?: ReactNode
}) {
  const inactive = post.flags.archived || post.flags.locked
  return (
    <div className={leading ? `${styles.actions} ${styles.compactActions}` : styles.actions}>
      {leading ? <div className={styles.compactVotes}>{leading}</div> : null}
      <Link
        className={styles.action}
        href={(detail ? '#comments' : post.permalink) as Route}
        transitionTypes={detail ? undefined : ['nav-forward']}
      >
        <svg aria-hidden="true" focusable="false" height="16" viewBox="0 0 20 20" width="16">
          <path d="M3 4h14v9H8l-4 3v-3H3z" />
        </svg>
        {detail ? (
          <LiveCount hiddenClass={styles.narrowHidden} initial={post.numComments} noun="comment" />
        ) : (
          <>
            {compactNumber(post.numComments)}
            <span className={styles.narrowHidden}>
              {` ${post.numComments === 1 ? 'comment' : 'comments'}`}
            </span>
          </>
        )}
      </Link>
      <div className={styles.group}>
        <SaveButton fullname={post.fullname} iconOnly key={String(post.saved)} saved={post.saved} />
        {post.removal ? null : <CopyMarkdown fullname={post.fullname} iconOnly post={null} />}
        {detail && !post.removal ? <TranslateButton fullname={post.fullname} iconOnly /> : null}
        <a
          className={styles.action}
          href={`https://www.reddit.com${post.permalink}`}
          rel="noopener noreferrer"
          target="_blank"
          title="Open on Reddit"
        >
          <ExternalIcon />
          <span className="visually-hidden">Open on Reddit</span>
        </a>
      </div>
      {inactive ? (
        <span className={styles.status}>
          {post.flags.archived ? 'Archived' : 'Comments locked'}
        </span>
      ) : null}
    </div>
  )
}

type ThumbMedia = Exclude<PostMediaView, { type: 'none' }>

/**
 * Compact's 72px thumbnail. It opens the post, or the article for a link
 * post; the title and link line say the same, so it stays out of the tab order.
 * Behind a reveal it shows the pre-blurred rendition or nothing.
 */
export function PostThumb({
  media,
  permalink,
  reveal,
}: {
  media: ThumbMedia
  permalink: string
  reveal: RevealReason
}) {
  const image = thumbImage(media)
  const source = reveal ? (image?.blurred ?? null) : image
  const kind =
    media.type === 'animated' || media.type === 'embed' || media.type === 'video'
      ? 'video'
      : media.type
  const content = (
    <>
      {source && image ? (
        <img
          alt=""
          className={styles.thumbImage}
          decoding="async"
          height={image.height}
          loading="lazy"
          sizes="72px"
          src={smallest(source)}
          srcSet={source.srcSet || undefined}
          width={image.width}
        />
      ) : null}
      {media.type === 'gallery' ? (
        <span className={styles.thumbCount}>{media.items.length}</span>
      ) : null}
      {media.type === 'link' ? (
        <span className={styles.thumbBadge}>
          <ChainIcon />
        </span>
      ) : null}
    </>
  )
  const common = {
    'aria-hidden': true,
    className: styles.thumb,
    'data-kind': kind,
    'data-reveal': reveal ?? undefined,
    tabIndex: -1,
  } as const
  return media.type === 'link' ? (
    <a {...common} href={media.url} rel="noopener noreferrer nofollow ugc" target="_blank">
      {content}
    </a>
  ) : (
    <Link {...common} href={permalink as Route} transitionTypes={['nav-forward']}>
      {content}
    </Link>
  )
}

/** The still a thumbnail shows: never a GIF or a video, which are full size. */
function thumbImage(media: ThumbMedia): ImageSet | null {
  switch (media.type) {
    case 'image':
      return media.image
    case 'animated':
    case 'video':
    case 'embed':
      return media.poster
    case 'link':
      return media.thumbnail
    case 'gallery':
      return thumbImage(media.items[0]!.media)
  }
}

/** The smallest rendition in a set, for browsers that ignore `srcset`. */
function smallest(set: { src: string; srcSet: string }): string {
  return set.srcSet.split(', ')[0]?.split(' ')[0] || set.src
}

/**
 * Self text, clamped in feeds. Images inside it follow the post's NSFW and
 * spoiler reveal, like its other media, so a body with inline
 * media waits behind the same "Show".
 */
export function PostBody({
  html,
  excerpt,
  reveal,
}: {
  html: SafeHtml
  excerpt: boolean
  reveal: RevealReason
}) {
  const body =
    excerpt && html.length > EXCERPT_CHARS ? (
      <div className={styles.excerpt}>
        <RedditHtml className={styles.excerptBody} html={html} />
        <details className={styles.more}>
          <summary>Read more</summary>
        </details>
      </div>
    ) : (
      <RedditHtml html={html} translatable={!excerpt} />
    )
  return reveal && hasInlineMedia(html) ? (
    <MediaReveal blurred={null} reason={reveal}>
      {body}
    </MediaReveal>
  ) : (
    body
  )
}

/** Mirrors the card's layout exactly, so the swap causes no layout shift. */
export function PostCardSkeleton() {
  return (
    <div aria-hidden="true" className={styles.card}>
      <div className={styles.votes}>
        <span className={`skeleton ${styles.voteSkeleton}`} />
      </div>
      <div className={styles.body}>
        <span className={`skeleton ${styles.metaSkeleton}`} />
        <span className={`skeleton ${styles.titleSkeleton}`} />
        <span className={`skeleton ${styles.titleSkeleton} ${styles.short}`} />
        <span className={`skeleton ${styles.mediaSkeleton}`} />
      </div>
    </div>
  )
}
