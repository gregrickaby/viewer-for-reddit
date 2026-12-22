import { FormattedText } from '@/components/design/ui/formatted-text'
import { MediaReveal, type RevealReason } from '@/components/media/media-reveal'
import { RedditHtml } from '@/components/reddit-html'
import { coverLoops, hasInlineMedia } from '@/lib/media/inline'
import type { PostView, SafeHtml } from '@/lib/view-models'

/** Why a post's inline media waits behind a "Show", if it does. */
export function revealReason(post: PostView, blurNsfw: boolean): RevealReason {
  return post.flags.spoiler ? 'spoiler' : post.flags.nsfw && blurNsfw ? 'nsfw' : null
}

/**
 * The reveal for the post's body. A spoiler text post is already behind the card's own cover, so
 * its body gets no second one.
 */
export function bodyReveal(post: PostView, blurNsfw: boolean): RevealReason {
  return post.flags.spoiler && post.media.type === 'none' ? null : revealReason(post, blurNsfw)
}

/**
 * The post's formatted text. Pictures inside it follow the post's NSFW and spoiler reveal, like
 * its other media.
 */
export function PostBodyText({ html, reveal }: { html: SafeHtml; reveal: RevealReason }) {
  const covered = reveal !== null && hasInlineMedia(html)
  const text = (
    <FormattedText place="post">
      <RedditHtml html={covered ? coverLoops(html) : html} translatable />
    </FormattedText>
  )
  return covered ? <MediaReveal reason={reveal}>{text}</MediaReveal> : text
}
