import 'server-only'

import * as z from 'zod'

import { FlairRichtextSchema, LinkSchema } from './generated'
import { MediaMetadata, MediaObject, Preview } from './media'
import { thing } from './things'

/**
 * The community's look, which Reddit adds to each post when asked with `sr_detail`. Any field may
 * be empty or missing, and one odd field drops only itself.
 */
const SrDetail = z.object({
  community_icon: z.string().nullish().catch(null),
  icon_img: z.string().nullish().catch(null),
  primary_color: z.string().nullish().catch(null),
  key_color: z.string().nullish().catch(null),
  over18: z.boolean().nullish().catch(null),
  over_18: z.boolean().nullish().catch(null),
})

/**
 * A post (`t3`). Picks only what the mappers read. If a picked key is missing
 * from the generated schema, typecheck fails: capture a sample that has it.
 * `extend` loosens fields that vary in production beyond our samples.
 */
export const Link = LinkSchema.pick({
  id: true,
  name: true,
  subreddit: true,
  subreddit_id: true,
  author: true,
  title: true,
  permalink: true,
  url: true,
  domain: true,
  created_utc: true,
  edited: true,
  score: true,
  hide_score: true,
  likes: true,
  num_comments: true,
  saved: true,
  over_18: true,
  spoiler: true,
  stickied: true,
  locked: true,
  archived: true,
  is_self: true,
  thumbnail: true,
  selftext: true,
  selftext_html: true,
  post_hint: true,
  distinguished: true,
  removed_by_category: true,
  url_overridden_by_dest: true,
  link_flair_text: true,
  link_flair_background_color: true,
  link_flair_text_color: true,
  link_flair_richtext: true,
  link_flair_template_id: true,
  author_flair_text: true,
  author_flair_background_color: true,
  author_flair_text_color: true,
  author_flair_richtext: true,
  thumbnail_width: true,
  thumbnail_height: true,
  is_gallery: true,
  is_video: true,
  crosspost_parent: true,
}).extend({
  link_flair_template_id: z.string().nullish().catch(undefined),
  is_video: z.boolean().nullish().catch(null),
  // Only the recent posts read needs it, so a post without one still shows.
  subreddit_id: z.string().nullish().catch(null),
  suggested_sort: z.string().nullish(),
  subreddit_type: z.string().nullish(),
  quarantine: z.boolean().nullish(),
  can_mod_post: z.boolean().nullish(),
  selftext: z.string().optional(),
  selftext_html: z.string().nullish(),
  thumbnail: z.string().nullish().catch(null),
  thumbnail_width: z.number().nullish(),
  thumbnail_height: z.number().nullish(),
  distinguished: z.string().nullish(),
  removed_by_category: z.string().nullish(),
  link_flair_text: z.string().nullish(),
  link_flair_background_color: z.string().nullish(),
  link_flair_text_color: z.string().nullish(),
  author_flair_text: z.string().nullish(),
  author_flair_background_color: z.string().nullish(),
  author_flair_text_color: z.string().nullish(),
  author_flair_richtext: z.array(FlairRichtextSchema).nullish().catch(null),
  // Decoration: an unexpected shape drops the emoji, not the whole thing.
  link_flair_richtext: z.array(FlairRichtextSchema).nullish().catch(null),
  // Media is decoration for the post: one odd field drops that media, not the post.
  preview: Preview.nullish().catch(null),
  media: MediaObject.nullish().catch(null),
  secure_media: MediaObject.nullish().catch(null),
  gallery_data: z
    .object({
      items: z.array(
        z.object({
          media_id: z.string(),
          caption: z.string().nullish(),
          outbound_url: z.string().nullish(),
        }),
      ),
    })
    .nullish()
    .catch(null),
  media_metadata: MediaMetadata.nullish().catch(null),
  // Parsed on demand by `crosspostParent`, one level deep.
  crosspost_parent_list: z.array(z.unknown()).nullish().catch(null),
  // Only present when the feed was asked for `sr_detail`; decoration, so a bad shape drops it.
  sr_detail: SrDetail.nullish().catch(null),
})

export const LinkThing = thing('t3', Link)

export type RedditLink = z.infer<typeof Link>

/** The original post a crosspost points at, or null. One level only. */
export function crosspostParent(link: RedditLink): RedditLink | null {
  const parsed = Link.safeParse(link.crosspost_parent_list?.[0])
  return parsed.success ? parsed.data : null
}
