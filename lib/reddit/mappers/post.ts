import 'server-only'

import { resolveMedia } from '@/lib/media/detect'
import { safeMediaUrl } from '@/lib/media/url'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import { crosspostParent, type RedditLink } from '@/lib/reddit/schemas/link'
import { COMMENT_SORTS, type CommentSort } from '@/lib/url-state'
import type { PostView } from '@/lib/view-models'

import {
  appPath,
  authorName,
  distinguishedFrom,
  editedAt,
  flairFrom,
  hexColor,
  removalFrom,
  toVote,
} from './shared'

/** Reddit's `live` suggested sort is the same newest-first order as `new`. */
function suggestedSort(value: string | null | undefined): CommentSort | null {
  return value === 'live' ? 'new' : (COMMENT_SORTS.find((sort) => sort === value) ?? null)
}

/** `viewer` is the signed-in username; it decides whether the post can be deleted. */
export function mapPost(link: RedditLink, viewer: string | null = null): PostView {
  const parent = crosspostParent(link)
  const removal = removalFrom(link.removed_by_category)

  return {
    id: link.id,
    fullname: `t3_${link.id}`,
    subreddit: link.subreddit,
    subredditId: link.subreddit_id?.replace(/^t5_/, ''),
    author: authorName(link.author),
    title: link.title,
    permalink: postPath(link),
    createdUtc: link.created_utc,
    editedUtc: editedAt(link.edited),
    score: link.score,
    hideScore: link.hide_score,
    likes: toVote(link.likes),
    numComments: link.num_comments,
    saved: link.saved,
    flags: {
      nsfw: link.over_18,
      spoiler: link.spoiler,
      stickied: link.stickied,
      locked: link.locked,
      archived: link.archived,
    },
    distinguished: distinguishedFrom(link.distinguished),
    removal,
    mine: viewer !== null && !removal && link.author.toLowerCase() === viewer.toLowerCase(),
    flair: flairFrom(
      link.link_flair_text,
      link.link_flair_background_color,
      link.link_flair_text_color,
      link.link_flair_richtext,
    ),
    // A deleted account keeps no flair.
    authorFlair: authorName(link.author)
      ? flairFrom(
          link.author_flair_text,
          link.author_flair_background_color,
          link.author_flair_text_color,
          link.author_flair_richtext,
        )
      : null,
    body: removal ? null : postBody(link, parent),
    media: resolveMedia(link),
    suggestedSort: suggestedSort(link.suggested_sort),
    crosspostFrom: parent
      ? {
          subreddit: parent.subreddit,
          author: authorName(parent.author),
          permalink: postPath(parent),
          title: parent.title,
          createdUtc: parent.created_utc,
          score: parent.score,
          hideScore: parent.hide_score,
          numComments: parent.num_comments,
        }
      : null,
    communityIcon: link.sr_detail ? communityIcon(link.sr_detail) : undefined,
    communityNsfw: link.sr_detail
      ? (link.sr_detail.over_18 ?? link.sr_detail.over18 ?? link.over_18)
      : undefined,
    communityColor: link.sr_detail
      ? (hexColor(link.sr_detail.primary_color) ?? hexColor(link.sr_detail.key_color))
      : undefined,
  }
}

/** Reddit escapes the ampersands of these addresses as HTML. */
function communityIcon(detail: NonNullable<RedditLink['sr_detail']>): string | null {
  const decode = (value: string | null | undefined) => value?.replaceAll('&amp;', '&')
  return safeMediaUrl(decode(detail.community_icon)) ?? safeMediaUrl(decode(detail.icon_img))
}

function postPath(link: RedditLink): string {
  return appPath(link.permalink, `/r/${link.subreddit}/comments/${link.id}`)
}

/** The post whose text shows: the post itself, else the original of a crosspost. */
export function selfTextSource(link: RedditLink, parent: RedditLink | null): RedditLink | null {
  return link.selftext_html ? link : parent
}

/** Self text, with inline media; a crosspost of a text post borrows the original's. */
function postBody(link: RedditLink, parent: RedditLink | null) {
  const source = selfTextSource(link, parent)
  return sanitizeRedditHtml(source?.selftext_html, {
    inlineMedia: { metadata: source?.media_metadata },
  })
}
