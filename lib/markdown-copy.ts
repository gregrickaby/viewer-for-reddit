import 'server-only'

import { communityName, isoTime } from '@/lib/format'
import { selfTextSource } from '@/lib/reddit/mappers/post'
import { authorName } from '@/lib/reddit/mappers/shared'
import type { RedditComment } from '@/lib/reddit/schemas/comment'
import { crosspostParent, type RedditLink } from '@/lib/reddit/schemas/link'

/*
 * Posts and comments as markdown, for pasting into an LLM. Reddit's own
 * syntax is copied as written. Pure: the caller has already refused removed items.
 */

const REDDIT = 'https://www.reddit.com'

/** Reddit's permalinks are paths; anything else falls back to `fallback`. */
function url(permalink: string, fallback: string): string {
  return `${REDDIT}${permalink.startsWith('/') ? permalink : fallback}`
}

/** A deleted account has no handle to link to. */
function by(author: string): string {
  const name = authorName(author)
  return name ? `u/${name}` : 'a deleted account'
}

function points(score: number, hidden: boolean): string {
  return hidden ? '' : ` · ${score} ${score === 1 ? 'point' : 'points'}`
}

/** Brackets and backslashes in the title and parentheses in the address would end the link early. */
function link(title: string, href: string): string {
  const text = title.replace(/[\\[\]]/g, '\\$&')
  return `[${text}](${href.replaceAll(' ', '%20').replaceAll(')', '%29')})`
}

function postBody(post: RedditLink): string {
  const text = selfTextSource(post, crosspostParent(post))?.selftext?.trim()
  if (text) return text
  if (post.is_self) return ''
  return link(post.title, post.url_overridden_by_dest ?? post.url)
}

/** A post as Markdown to paste elsewhere: title, byline, link, and body. */
export function postMarkdown(post: RedditLink): string {
  const header = [
    `# ${post.title}`,
    '',
    `Post by ${by(post.author)} in ${communityName(post.subreddit)} · ${isoTime(post.created_utc)}${points(post.score, post.hide_score)}`,
    `<${url(post.permalink, `/r/${post.subreddit}/comments/${post.id}`)}>`,
  ]
  const body = postBody(post)
  return (body ? [...header, '', body] : header).join('\n')
}

/** A comment as Markdown to paste elsewhere: byline, link, and body. */
export function commentMarkdown(comment: RedditComment, post: RedditLink): string {
  return [
    `Comment by ${by(comment.author)} on "${post.title}" in ${communityName(comment.subreddit)} · ${isoTime(comment.created_utc)}${points(comment.score, comment.score_hidden)}`,
    `<${url(comment.permalink, `/r/${comment.subreddit}/comments/${post.id}`)}>`,
    '',
    comment.body,
  ].join('\n')
}
