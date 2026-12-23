import 'server-only'

import { logger } from '@/lib/logger'

import { downloadBytes } from './card-picture'

/*
 * What a shared post's card needs to draw its title. The image library draws crossed boxes for a
 * character it has no font for, and a gap for an emoji it can't download, instead of failing.
 * So each character is proven to have a glyph, and each emoji a picture, before the drawing.
 * Fonts come from Google Fonts, which receives those characters of the public title. Nothing is
 * kept.
 */

const SHEET_HOST = 'https://fonts.googleapis.com/css2'
const FONT_HOST = 'https://fonts.gstatic.com/'
const SHEET_MAX_BYTES = 64 * 1024
const FONT_MAX_BYTES = 2 * 1024 * 1024
/** Everything one title needs, however many downloads that takes. */
const TITLE_WAIT_MS = 3000
/** The image library's own address for an emoji's picture. */
const EMOJI_URL = 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/'
const EMOJI_MAX_BYTES = 256 * 1024
/** Different emoji drawn from one title. The rest are left out. */
const MAX_EMOJI = 20

/**
 * The scripts the image library draws correctly. It reorders, joins and stacks nothing, so the
 * rest come out wrong even with a font (Hebrew, Arabic, Thai, Khmer and the scripts of India).
 */
const DRAWABLE =
  /^[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Georgian}\p{sc=Armenian}\p{sc=Common}\p{sc=Inherited}]*$/u
const LATIN = /^[\p{sc=Latin}\p{sc=Common}\p{sc=Inherited}]*$/u

/** What the image library takes for an emoji and downloads as a picture: its own pattern. */
const EMOJI_PART = String.raw`\p{Emoji}(?:\p{EMod}|[\u{E0020}-\u{E007E}]+\u{E007F}|\uFE0F?\u20E3?)`
const EMOJI = new RegExp(
  String.raw`\p{RI}{2}|(?![#*\d](?!\uFE0F?\u20E3))${EMOJI_PART}(?:\u200D${EMOJI_PART})*`,
  'u',
)

/** Whether a font has a glyph for this code point. */
export type Coverage = (codePoint: number) => boolean

export interface TitleFont {
  name: string
  data: Buffer
  weight: 400 | 700
  style: 'normal'
}

/** Which characters a TrueType or OpenType font maps to a glyph. Throws on anything else. */
export function fontCoverage(font: Buffer): Coverage {
  const ranges: Array<[start: number, end: number]> = []
  const tables = font.readUInt16BE(4)
  let cmap = 0
  for (let index = 0; index < tables; index++) {
    const record = 12 + index * 16
    if (font.toString('latin1', record, record + 4) === 'cmap') {
      cmap = font.readUInt32BE(record + 8)
    }
  }
  if (!cmap) throw new Error('Not a font')

  for (let index = 0; index < font.readUInt16BE(cmap + 2); index++) {
    const table = cmap + font.readUInt32BE(cmap + 8 + index * 8)
    const format = font.readUInt16BE(table)
    if (format === 12) {
      for (let group = 0; group < font.readUInt32BE(table + 12); group++) {
        const at = table + 16 + group * 12
        ranges.push([font.readUInt32BE(at), font.readUInt32BE(at + 4)])
      }
    } else if (format === 4) {
      const size = font.readUInt16BE(table + 6)
      for (let segment = 0; segment < size; segment += 2) {
        const end = font.readUInt16BE(table + 14 + segment)
        const start = font.readUInt16BE(table + 16 + size + segment)
        const delta = font.readUInt16BE(table + 16 + size * 2 + segment)
        const offsetAt = table + 16 + size * 3 + segment
        const offset = font.readUInt16BE(offsetAt)
        for (let code = start; code <= end && code < 0xffff; code++) {
          let glyph = code
          if (offset) glyph = font.readUInt16BE(offsetAt + offset + (code - start) * 2)
          // Glyph 0 is the box for a missing character.
          if (glyph && (glyph + delta) % 0x10000) ranges.push([code, code])
        }
      }
    }
  }
  return (codePoint) => ranges.some(([start, end]) => codePoint >= start && codePoint <= end)
}

const segmenter = new Intl.Segmenter()

function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), ({ segment }) => segment)
}

function codePoints(text: string): number[] {
  return Array.from(text, (character) => character.codePointAt(0)!)
}

/** The text with its flag letters as plain ones. */
function asLetters(text: string): string {
  return text.replace(/\p{RI}/gu, (letter) =>
    String.fromCodePoint(letter.codePointAt(0)! - 0x1f1e6 + 65),
  )
}

/**
 * A flag's letter on its own as the plain letter. The library puts a title's emoji together before
 * it splits them again, so two lone ones would become a flag it has no font or picture for.
 */
function plainLetter(grapheme: string): string {
  return grapheme.match(/\p{RI}/gu)?.length === 1 ? asLetters(grapheme) : grapheme
}

/**
 * The title as it is drawn: composed, with lone flag letters as plain ones, and outside emoji
 * without invisible characters or marks that compose with no letter, which the library draws
 * beside theirs.
 */
function tidy(title: string): string {
  return graphemes(title.normalize('NFC'))
    .map(plainLetter)
    .map((grapheme) =>
      EMOJI.test(grapheme)
        ? grapheme
        : grapheme.replace(/[\p{Default_Ignorable_Code_Point}\p{Mn}]/gu, ''),
    )
    .join('')
    .replace(/\s/gu, ' ')
}

/** Whether the library finds `grapheme` in one font: the first that has its first character. */
function isCovered(grapheme: string, fonts: readonly Coverage[]): boolean {
  if (grapheme === ' ') return true
  const points = codePoints(grapheme)
  const font = fonts.find((covers) => covers(points[0]!))
  return Boolean(font && points.every(font))
}

/** The title without its emoji, or `''` when nothing is left. */
export function withoutEmoji(title: string): string {
  const rest = graphemes(title)
    .filter((grapheme) => !EMOJI.test(grapheme))
    .join('')
  return rest.trim() ? rest : ''
}

/** The name the image library gives an emoji's picture: its code points. */
function emojiName(emoji: string): string {
  const shown = emoji.includes('\u200D') ? emoji : emoji.replaceAll('\uFE0F', '')
  return codePoints(shown)
    .map((point) => point.toString(16))
    .join('-')
}

/**
 * The title without the emoji the library couldn't download, except that two flag letters it asked
 * for are then drawn as letters. It asks for those no font draws, each once and `MAX_EMOJI` at most,
 * and the library never sees a missing one, whose answer it would take for the picture.
 */
async function dropMissingEmoji(title: string, fonts: readonly Coverage[], signal: AbortSignal) {
  const wanted = [
    ...new Set(graphemes(title).filter((part) => EMOJI.test(part) && !isCovered(part, fonts))),
  ]
  const asked = wanted.slice(0, MAX_EMOJI)
  let failed = false
  const answers = await Promise.all(
    asked.map(async (emoji) => {
      const url = `${EMOJI_URL}${emojiName(emoji)}.svg`
      const { status, bytes } = await downloadBytes(url, EMOJI_MAX_BYTES, { signal })
      // A 404 is an answer: the set has no such emoji.
      if (!bytes && status !== 404) failed = true
      return bytes ? emoji : null
    }),
  )
  if (failed) logger.warn('[card] emoji download failed')
  const missing = new Set(wanted.filter((emoji) => !answers.includes(emoji)))
  const kept = graphemes(title)
    .map((grapheme) => {
      if (!missing.has(grapheme)) return grapheme
      return asked.includes(grapheme) && /^\p{RI}{2}$/u.test(grapheme) ? asLetters(grapheme) : ''
    })
    .join('')
  return { title: kept.trim() ? kept : '', failed }
}

/** The Latin text of a title that `base` can draw, or `''` when no letter or number is left. */
export function latinOnly(title: string, base: Coverage): string {
  const latin = graphemes(tidy(title))
    .filter(
      (grapheme) => !EMOJI.test(grapheme) && LATIN.test(grapheme) && isCovered(grapheme, [base]),
    )
    .join('')
  return /[\p{L}\p{N}]/u.test(latin) ? latin : ''
}

/**
 * A family cut to `text`: its font, `'none'` when the family has none of those characters, or
 * `'failed'` when Google Fonts can't be asked or gives no usable font.
 */
async function loadFamily(name: string, weight: 400 | 700, text: string, signal: AbortSignal) {
  const family = name.replaceAll(' ', '+') + (weight === 700 ? ':wght@700' : '')
  try {
    const sheet = await downloadBytes(
      `${SHEET_HOST}?family=${family}&text=${encodeURIComponent(text)}`,
      SHEET_MAX_BYTES,
      { signal },
    )
    const url = /src: url\(([^)]+)\) format\('(?:truetype|opentype)'\)/.exec(
      String(sheet.bytes),
    )?.[1]
    if (url?.startsWith(FONT_HOST)) {
      const { status, bytes } = await downloadBytes(url, FONT_MAX_BYTES, { signal })
      // Google Fonts refuses the file of a font that would hold no glyph.
      if (status === 400) return 'none'
      if (bytes) {
        const font: TitleFont = { name, data: bytes, weight, style: 'normal' }
        return { font, covers: fontCoverage(bytes) }
      }
    }
  } catch {
    // Not a font: logged below.
  }
  logger.warn('[card] font download failed', { family: name })
  return 'failed'
}

/** The families that draw these characters, in the order the library looks through them. */
function familiesFor(text: string): Array<[name: string, characters: RegExp]> {
  const families: Array<[string, RegExp]> = []
  const cjk = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\u3000-\u303f\uff00-\uffef]/gu
  const other = /[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}]/gu
  if (other.test(text)) {
    families.push(['Noto Sans', /[\p{sc=Latin}\p{sc=Cyrillic}\p{sc=Greek}\p{sc=Common}\p{M}]/gu])
  }
  if (/\p{sc=Georgian}/u.test(text)) families.push(['Noto Sans Georgian', /\p{scx=Geor}/gu])
  if (/\p{sc=Armenian}/u.test(text)) families.push(['Noto Sans Armenian', /\p{scx=Armn}/gu])
  // Japanese and Korean fonts hold Han characters too.
  const kana = /[\p{sc=Hira}\p{sc=Kana}]/u.test(text)
  const hangul = /\p{sc=Hang}/u.test(text)
  if (kana) families.push(['Noto Sans JP', cjk])
  if (hangul) families.push(['Noto Sans KR', cjk])
  if (!kana && !hangul && text.match(cjk)) families.push(['Noto Sans SC', cjk])
  return families
}

/** Symbols the families above may lack. Two of these come in one weight only. */
const SYMBOL_FAMILIES: Array<[string, 400 | 700]> = [
  ['Noto Sans', 700],
  ['Noto Sans Symbols', 700],
  ['Noto Sans Symbols 2', 400],
  ['Noto Sans Math', 400],
]

/**
 * The title to draw and the fonts to draw it with, beside `base`. A title with a character no
 * font here draws correctly is cut to its Latin text, and an emoji with no picture is left out.
 * `failed` means something asked for didn't arrive in time, so another try may draw more.
 */
export async function loadTitleFonts(
  title: string,
  base: Coverage,
): Promise<{ title: string; fonts: TitleFont[]; failed: boolean }> {
  const signal = AbortSignal.timeout(TITLE_WAIT_MS)
  const whole = tidy(title)
  const words = graphemes(whole).filter((grapheme) => !EMOJI.test(grapheme))
  const fallback = (failed: boolean) => ({ title: latinOnly(title, base), fonts: [], failed })
  if (!words.every((grapheme) => DRAWABLE.test(grapheme))) return fallback(false)

  const coverage = [base]
  const fonts: TitleFont[] = []
  let failed = false
  const missing = () => words.filter((grapheme) => !isCovered(grapheme, coverage))
  const unique = () => [...new Set(missing().join(''))].join('')

  async function load(families: Array<[name: string, weight: 400 | 700, text: string]>) {
    const loaded = await Promise.all(families.map((family) => loadFamily(...family, signal)))
    for (const result of loaded) {
      if (result === 'failed') failed = true
      else if (result !== 'none') {
        fonts.push(result.font)
        coverage.push(result.covers)
      }
    }
  }

  const wanted = unique()
  if (wanted) {
    await load(
      familiesFor(wanted).map(([name, characters]) => [
        name,
        700,
        wanted.match(characters)?.join('') ?? wanted,
      ]),
    )
    // Han that the Japanese or Korean font lacks.
    const han = unique()
      .match(/\p{sc=Han}/gu)
      ?.join('')
    if (!failed && han && !fonts.some(({ name }) => name === 'Noto Sans SC')) {
      await load([['Noto Sans SC', 700, han]])
    }
    const symbols = unique()
    if (!failed && symbols && /^\p{sc=Common}+$/u.test(symbols)) {
      const asked = new Set(fonts.map(({ name }) => name))
      await load(
        SYMBOL_FAMILIES.filter(([name]) => !asked.has(name)).map(([name, weight]) => [
          name,
          weight,
          symbols,
        ]),
      )
    }
    if (missing().length) return fallback(failed)
  }
  const drawn = await dropMissingEmoji(whole, coverage, signal)
  return { title: drawn.title, fonts, failed: failed || drawn.failed }
}
