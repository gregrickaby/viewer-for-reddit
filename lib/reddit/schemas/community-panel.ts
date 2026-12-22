import 'server-only'

import * as z from 'zod'

import { FlairRichtextSchema } from './generated'

/*
 * A community's rules and widgets.
 *
 * The widget kinds and their fields follow PRAW's documentation of
 * `GET /r/<name>/api/widgets` (praw/models/reddit/widgets.py,
 * https://praw.readthedocs.io/en/stable/code_overview/models/subredditwidgets.html), and no
 * response has been seen here. PRAW doesn't list the fields of a calendar event, of a related
 * community, or of a moderator beyond the name, so those are guesses. Everything is parsed one
 * item at a time: an unknown kind or an item that doesn't fit is left out.
 */

const text = z.string().nullish().catch(undefined)
const size = z.number().positive().nullish().catch(undefined)
const flag = z.boolean().nullish().catch(undefined)

/** The items of a list that fit `schema`. Anything that isn't a list is empty. */
function each<T>(schema: z.ZodType<T>) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((list) =>
      list.flatMap((entry) => {
        const parsed = schema.safeParse(entry)
        return parsed.success ? [parsed.data] : []
      }),
    )
}

/** `/r/<name>/about/rules`. `kind` is `link`, `comment` or `all`. */
export const RulesResponse = z.object({
  rules: each(z.object({ short_name: z.string(), description_html: text, kind: text })),
})

export const WidgetsResponse = z.object({
  items: z.record(z.string(), z.unknown()).catch({}),
  layout: z
    .object({
      topbar: z.object({ order: each(z.string()) }).catch({ order: [] }),
      sidebar: z.object({ order: each(z.string()) }).catch({ order: [] }),
      moderatorWidget: z.string().nullish().catch(undefined),
    })
    .catch({ topbar: { order: [] }, sidebar: { order: [] } }),
})

const shortName = text

const Button = z.object({
  kind: text,
  text: z.string(),
  url: text,
  linkUrl: text,
  width: size,
  height: size,
})

const Picture = z.object({ url: z.string(), width: size, height: size, linkUrl: text })

/** PRAW takes either a name or an object with one. */
const Related = z.union([
  z.string().transform((name) => ({ name })),
  z.object({
    name: z.string(),
    subscribers: z.number().nullish().catch(undefined),
    communityIcon: text,
    iconUrl: text,
    primaryColor: text,
    isNSFW: flag,
  }),
])

const MenuLink = z.object({ text: z.string(), url: z.string() })

/** A submenu has `children` in place of an address. */
const MenuEntry = z.union([MenuLink, z.object({ text: z.string(), children: each(MenuLink) })])

const FlairTemplate = z.object({
  text,
  backgroundColor: text,
  textColor: text,
  richtext: z.array(FlairRichtextSchema).nullish().catch(null),
})

const CalendarEvent = z.object({
  title: z.string(),
  startTime: z.number().nullish().catch(undefined),
  allDay: flag,
  location: text,
  description: text,
})

export const Widget = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('textarea'), shortName, textHtml: z.string() }),
  z.object({ kind: z.literal('custom'), shortName, textHtml: z.string() }),
  z.object({
    kind: z.literal('button'),
    shortName,
    descriptionHtml: text,
    buttons: each(Button),
  }),
  z.object({ kind: z.literal('image'), shortName, data: each(Picture) }),
  z.object({ kind: z.literal('community-list'), shortName, data: each(Related) }),
  z.object({
    kind: z.literal('calendar'),
    shortName,
    configuration: z.object({ showDescription: flag, showLocation: flag }).catch({}),
    data: each(CalendarEvent),
  }),
  z.object({
    kind: z.literal('post-flair'),
    shortName,
    order: each(z.string()),
    templates: z.record(z.string(), FlairTemplate.catch({})).catch({}),
  }),
  z.object({ kind: z.literal('menu'), data: each(MenuEntry) }),
  z.object({ kind: z.literal('moderators'), mods: each(z.object({ name: z.string() })) }),
  z.object({ kind: z.literal('subreddit-rules'), shortName }),
])

export type RedditWidget = z.infer<typeof Widget>
