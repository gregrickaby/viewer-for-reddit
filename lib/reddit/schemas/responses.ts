import 'server-only'

import * as z from 'zod'

import { FlairRichtextSchema } from './generated'
import { ListingEnvelope } from './things'

/*
 * Response envelopes for endpoints that don't return a plain Listing.
 * Their items are still parsed per item with the curated thing schemas.
 */

/** `/comments/{id}`: the post listing, then the comment listing. */
export const CommentsResponse = z.tuple([ListingEnvelope, ListingEnvelope])

/** `[code, message, field]`, for example `["THREAD_LOCKED", "that thread is locked", "parent"]`. */
export const FormError = z.tuple([z.string(), z.string()], z.string().nullable())

/**
 * The `api_type=json` envelope used by `/api/comment`, `/api/editusertext`,
 * and `/api/morechildren`. `data.things` holds `t1`/`more` things.
 */
export const FormResponse = z.object({
  json: z.object({
    errors: z.array(FormError),
    data: z.object({ things: z.array(z.unknown()) }).optional(),
  }),
})

/** `/api/submit`. `data` names the new post. */
export const SubmitResponse = z.object({
  json: z.object({
    errors: z.array(FormError),
    data: z.object({ id: z.string().regex(/^[a-z0-9]+$/) }).optional(),
  }),
})

/**
 * `/api/submit` for a picture or a video, and `/api/submit_gallery_post.json`. A picture or video
 * answers with a socket that says where the post is once Reddit has processed it.
 */
export const MediaSubmitResponse = z.object({
  json: z.object({
    errors: z.array(FormError),
    data: z
      .object({
        id: z.string().nullish(),
        url: z.string().nullish(),
        websocket_url: z.string().nullish(),
      })
      .optional(),
  }),
})

/** What the processing socket says. */
export const ProcessingMessage = z.object({
  type: z.string(),
  payload: z.object({ redirect: z.string().nullish() }).nullish(),
})

/** `/api/media/asset.json`: where to upload a file, and the form fields the upload takes. */
export const AssetLease = z.object({
  args: z.object({
    action: z.string(),
    fields: z.array(
      z.object({
        // Each goes into a multipart header or part, which a line break or quote could split.
        name: z.string().regex(/^[\w$.-]+$/),
        value: z.string().regex(/^[^\r\n]*$/),
      }),
    ),
  }),
  asset: z.object({ asset_id: z.string().regex(/^[\w-]+$/) }),
})

/** `/r/<name>/api/flairselector`: the flair a new post can take. */
export const FlairSelector = z.object({
  choices: z
    .array(
      z.object({
        flair_template_id: z.string(),
        flair_text: z.string().nullish(),
        flair_text_editable: z.boolean().nullish(),
        richtext: z.array(FlairRichtextSchema).nullish().catch(null),
      }),
    )
    .nullish(),
})

/** `/api/v1/<name>/post_requirements`, the parts the create-post form uses. */
export const PostRequirements = z.object({
  is_flair_required: z.boolean().nullish(),
  body_restriction_policy: z.string().nullish(),
})

/** `/api/multi/mine`: a bare array of `LabeledMulti` things. */
export const MultiListResponse = z.array(z.unknown())

/** Vote, save, subscribe, and similar writes return `{}`. */
export const EmptyResponse = z.object({}).loose()
