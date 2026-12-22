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

/** Self text as plain text for the card's preview: inline spoilers left out, tags dropped, entities read, spaces folded. */
export function previewText(html: string | null): string | undefined {
  if (!html) return undefined
  const text = html
    .replace(/<label\b[^>]*\bdata-spoiler\b[^>]*>.*?<\/label>/gis, ' ')
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/blockquote|\/pre|\/tr)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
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
