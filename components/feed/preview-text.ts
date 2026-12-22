/** The longest text preview handed to the card, which clamps it to a few lines. */
const PREVIEW_CHARS = 1000

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

/** A tag, or what is left of one that never closes: it takes every `<` there is. */
const TAG = /<[^>]*(?:>|$)/g

/**
 * The text of `html` in one pass: tags dropped, block ends spaced, and spoilers left out,
 * however deeply nested. A spoiler that never closes hides the rest.
 */
function visibleText(html: string): string {
  let text = ''
  let depth = 0
  let end = 0
  for (const { 0: tag, index } of html.matchAll(TAG)) {
    if (depth === 0) text += html.slice(end, index)
    end = index + tag.length
    if (/^<\/label\b/i.test(tag)) depth = Math.max(0, depth - 1)
    else if (/^<label\b/i.test(tag) && (depth > 0 || /\bdata-spoiler\b/i.test(tag))) {
      if (depth === 0) text += ' '
      depth += 1
    } else if (depth === 0 && /^<(br|\/p|\/li|\/h[1-6]|\/blockquote|\/pre|\/tr)\b/i.test(tag)) {
      text += ' '
    }
  }
  return depth === 0 ? text + html.slice(end) : text
}

/** Self text as plain text for the card's preview: inline spoilers left out, tags dropped, entities read, spaces folded. */
export function previewText(html: string | null): string | undefined {
  if (!html) return undefined
  const text = visibleText(html)
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
      if (entity.startsWith('#')) {
        const hex = entity[1]?.toLowerCase() === 'x'
        const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10)
        return Number.isInteger(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : match
      }
      return ENTITIES[entity.toLowerCase()] ?? match
    })
    .replace(/\s+/g, ' ')
    .trim()
  return text ? text.slice(0, PREVIEW_CHARS) : undefined
}
