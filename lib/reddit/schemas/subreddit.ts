import 'server-only'

import * as z from 'zod'

import { FlairRichtextSchema, SubredditSchema } from './generated'
import { thing } from './things'

/**
 * A subreddit (`t5`). Followed users appear as `t5` too, with
 * `subreddit_type: "user"` and `display_name: "u_<name>"`.
 */
export const Subreddit = SubredditSchema.pick({
  id: true,
  name: true,
  display_name: true,
  title: true,
  url: true,
  subreddit_type: true,
  created_utc: true,
  public_description: true,
  public_description_html: true,
  subscribers: true,
  over18: true,
  quarantine: true,
  user_is_subscriber: true,
  user_has_favorited: true,
  icon_img: true,
  community_icon: true,
  banner_img: true,
  banner_background_image: true,
  primary_color: true,
  key_color: true,
  submission_type: true,
  spoilers_enabled: true,
  user_is_banned: true,
  user_is_contributor: true,
  user_is_moderator: true,
  allow_galleries: true,
  allow_images: true,
  allow_videos: true,
  link_flair_enabled: true,
  wiki_enabled: true,
}).extend({
  // The reader's own flair here. One odd field drops only itself.
  user_flair_enabled_in_sr: z.boolean().nullish().catch(undefined),
  can_assign_user_flair: z.boolean().nullish().catch(undefined),
  user_flair_template_id: z.string().nullish().catch(undefined),
  user_flair_text: z.string().nullish().catch(undefined),
  user_flair_background_color: z.string().nullish().catch(undefined),
  user_flair_text_color: z.string().nullish().catch(undefined),
  user_flair_richtext: z.array(FlairRichtextSchema).nullish().catch(undefined),
  wiki_enabled: z.boolean().nullish(),
  allow_galleries: z.boolean().nullish(),
  allow_images: z.boolean().nullish(),
  allow_videos: z.boolean().nullish(),
  link_flair_enabled: z.boolean().nullish(),
  submission_type: z.string().nullish(),
  spoilers_enabled: z.boolean().nullish(),
  user_is_banned: z.boolean().nullish(),
  user_is_contributor: z.boolean().nullish(),
  user_is_moderator: z.boolean().nullish(),
  public_description: z.string().nullish(),
  public_description_html: z.string().nullish(),
  subscribers: z.number().nullish(),
  over18: z.boolean().nullish(),
  quarantine: z.boolean().nullish(),
  user_is_subscriber: z.boolean().nullish(),
  user_has_favorited: z.boolean().nullish(),
  icon_img: z.string().nullish(),
  community_icon: z.string().nullish(),
  banner_img: z.string().nullish(),
  banner_background_image: z.string().nullish(),
  primary_color: z.string().nullish(),
  key_color: z.string().nullish(),
})

export const SubredditThing = thing('t5', Subreddit)

export type RedditSubreddit = z.infer<typeof Subreddit>
