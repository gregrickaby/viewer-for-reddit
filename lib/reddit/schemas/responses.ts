import 'server-only'

import * as z from 'zod'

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

/** `/api/v1/<name>/post_requirements`, the parts the create-post form uses. */
export const PostRequirements = z.object({
  is_flair_required: z.boolean().nullish(),
  body_restriction_policy: z.string().nullish(),
})

/** `/r/<name>/about/rules`. `kind` is `link`, `comment` or `all`. */
export const RulesResponse = z.object({
  rules: z.array(
    z.object({
      short_name: z.string(),
      description_html: z.string().nullish(),
      kind: z.string().nullish(),
    }),
  ),
})

/** `/api/multi/mine`: a bare array of `LabeledMulti` things. */
export const MultiListResponse = z.array(z.unknown())

/** Vote, save, subscribe, and similar writes return `{}`. */
export const EmptyResponse = z.object({}).loose()
