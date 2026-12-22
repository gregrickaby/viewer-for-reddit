import 'server-only'

import { withoutEmojiCodes } from '@/lib/format'
import { safeMediaUrl } from '@/lib/media/url'
import { resolveRedditLink } from '@/lib/reddit/links'
import type { FlairRichtext } from '@/lib/reddit/schemas/generated'
import { isFlairName } from '@/lib/url-state'
import type { Distinguished, FlairPart, FlairView, Removal, Vote } from '@/lib/view-models'

/** Reddit's `likes`: true → 1, false → -1, null → 0. */
export function toVote(likes: boolean | null | undefined): Vote {
  return likes === true ? 1 : likes === false ? -1 : 0
}

/** `edited` is `false` or the edit time in seconds (rarely a bare `true`, which has no time). */
export function editedAt(edited: boolean | number): number | null {
  return typeof edited === 'number' ? edited : null
}

/** Deleted accounts show as `[deleted]`. */
export function authorName(author: string): string | null {
  return author === '[deleted]' ? null : author
}

/** `removed_by_category` is `deleted` when the author did it; anything else means removed. */
export function removalFrom(category: string | null | undefined): Removal | null {
  if (!category) return null
  return category === 'deleted' ? 'deleted' : 'removed'
}

export function distinguishedFrom(value: string | null | undefined): Distinguished {
  return value === 'moderator' || value === 'admin' ? value : null
}

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** A color safe to put in a style attribute, or null. Reddit sends `""` for "none". */
export function hexColor(value: string | null | undefined): string | null {
  return value && HEX_COLOR.test(value) ? value : null
}

/**
 * Reddit's rich flair: text runs and emoji images. An emoji whose image isn't a Reddit
 * media URL stays as its `:name:` text.
 */
function flairParts(richtext: readonly FlairRichtext[]): FlairPart[] {
  return richtext.flatMap((part): FlairPart[] => {
    if (part.e === 'emoji' && part.a) {
      const src = safeMediaUrl(part.u)
      const name = part.a.replace(/^:|:$/g, '')
      return src && name ? [{ kind: 'emoji', name, src }] : [{ kind: 'text', text: part.a }]
    }
    return part.e === 'text' && part.t ? [{ kind: 'text', text: part.t }] : []
  })
}

/** Trims the flair as a whole: the outer text runs, not the spaces between parts. */
function trimParts(parts: FlairPart[]): FlairPart[] {
  const trimmed = parts.map((part, index) => {
    if (part.kind !== 'text') return part
    let text = part.text
    if (index === 0) text = text.trimStart()
    if (index === parts.length - 1) text = text.trimEnd()
    return { ...part, text }
  })
  return trimmed.filter((part) => part.kind !== 'text' || part.text !== '')
}

/** Null when there is nothing to show. Emoji parts come from `richtext`, else `text` is used. */
export function flairFrom(
  text: string | null | undefined,
  background: string | null | undefined,
  textColor: string | null | undefined,
  richtext?: readonly FlairRichtext[] | null,
): FlairView | null {
  const rich = trimParts(flairParts(richtext ?? []))
  const trimmed = text?.trim()
  const shown = withoutEmojiCodes(trimmed ?? '')
  const parts: FlairPart[] = rich.length > 0 ? rich : shown ? [{ kind: 'text', text: shown }] : []
  if (parts.length === 0) return null
  return {
    text:
      trimmed ||
      parts.map((part) => (part.kind === 'text' ? part.text : `:${part.name}:`)).join(''),
    parts,
    backgroundColor: hexColor(background),
    textColor: textColor === 'light' ? 'light' : 'dark',
  }
}

/** A flair with the template it was made from, when Reddit names one. */
export function withTemplate(
  flair: FlairView | null,
  templateId: string | null | undefined,
): FlairView | null {
  return flair && templateId ? { ...flair, templateId } : flair
}

/** A post's own flair, which also links to the community's other posts with it. */
export function postFlairFrom(...args: Parameters<typeof flairFrom>): FlairView | null {
  const flair = flairFrom(...args)
  const raw = args[0]
  return flair && isFlairName(raw) ? { ...flair, filter: raw } : flair
}

/** An emoji code, which has a letter, so a time such as 12:30:45 isn't one. */
const EMOJI_CODE = /:(?=[\w-]*[a-z])[\w-]+:/gi

/**
 * A flair to pick, as its parts: emoji with a picture are drawn, and codes without one are left
 * out. A flair that is nothing but codes keeps their names.
 */
export function flairChoiceParts(
  text: string,
  richtext?: readonly FlairRichtext[] | null,
): FlairPart[] {
  const source = flairFrom(text, null, null, richtext)?.parts ?? []
  const parts = trimParts(
    source.map((part) =>
      part.kind === 'text'
        ? { ...part, text: part.text.replace(EMOJI_CODE, '').replace(/\s{2,}/g, ' ') }
        : part,
    ),
  )
  if (parts.length > 0) return parts
  const names = text.match(EMOJI_CODE)?.map((code) => code.slice(1, -1)) ?? []
  return [{ kind: 'text', text: names.join(' ') || text }]
}

/** Reddit's `flairselector` answer as flairs to pick. */
export function mapFlairChoices({
  choices,
}: {
  choices?:
    | {
        flair_template_id: string
        flair_text?: string | null
        flair_text_editable?: boolean | null
        richtext?: FlairRichtext[] | null
      }[]
    | null
}) {
  return (choices ?? []).map((choice) => {
    const text = choice.flair_text || 'Flair'
    return {
      id: choice.flair_template_id,
      text,
      parts: flairChoiceParts(text, choice.richtext),
      editable: choice.flair_text_editable === true,
    }
  })
}

/** Reddit's permalink as an app route, or `fallback` when it isn't one we render. */
export function appPath(permalink: string | undefined, fallback: string): string {
  const resolved = permalink ? resolveRedditLink(permalink) : null
  return resolved?.internal ? resolved.href : fallback
}
