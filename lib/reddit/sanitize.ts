import 'server-only'

import sanitizeHtml from 'sanitize-html'

import { inlineMedia } from '@/lib/media/inline'
import { isOwnApiUrl } from '@/lib/media/url'
import type { SafeHtml } from '@/lib/view-models'

import { resolveRedditLink } from './links'

/*
 * The only producer of `SafeHtml`. Reddit's own
 * markdown-to-HTML output (`selftext_html` / `body_html`, fetched with raw_json=1)
 * is reduced to a strict allowlist, links are rewritten to app routes,
 * spoilers become a labelled checkbox, and code blocks and tables can be scrolled by keyboard.
 */

const ALIGNMENTS = new Set(['left', 'center', 'right'])

type Attributes = sanitizeHtml.Attributes

/** Keep `align` only when it is a known value (sanitize-html would leave a bare `align`). */
const alignedCell: sanitizeHtml.Transformer = (tagName, attribs) => {
  const kept: Attributes = {}
  if (attribs.align && ALIGNMENTS.has(attribs.align)) kept.align = attribs.align
  return { tagName, attribs: kept }
}

/** Internal links stay in-app; external ones open safely in a new tab; unsafe ones lose the link. */
const rewriteLink: sanitizeHtml.Transformer = (tagName, attribs) => {
  const resolved =
    attribs.href && !isOwnApiUrl(attribs.href) ? resolveRedditLink(attribs.href) : null
  if (!resolved) return { tagName: 'span', attribs: {} }
  const kept: Attributes = { href: resolved.href }
  if (!resolved.internal) {
    kept.target = '_blank'
    kept.rel = 'noopener noreferrer nofollow ugc'
  }
  return { tagName, attribs: kept }
}

/**
 * Reddit spoilers (`>!text!<`) become a `<label data-spoiler>`; `withSpoilerControls` adds the
 * checkbox that opens it. Reddit's own `label` is dropped, so only this transform makes one.
 */
const spoiler: sanitizeHtml.Transformer = (tagName, attribs) => {
  const isSpoiler = attribs.class?.split(/\s+/).includes('md-spoiler-text') ?? false
  const attributes: Attributes = isSpoiler ? { 'data-spoiler': '' } : {}
  return { tagName: isSpoiler ? 'label' : tagName, attribs: attributes }
}

/** Reddit's own `label` becomes a plain span, so the only labels are the spoilers made above. */
const plainSpan: sanitizeHtml.Transformer = () => ({ tagName: 'span', attribs: {} })

/** A code block takes focus so the keyboard can scroll it. */
const codeBlock: sanitizeHtml.Transformer = (tagName) => ({
  tagName,
  attribs: { tabindex: '0' },
})

const SPOILER_OPEN =
  '<label data-spoiler=""><input aria-label="Show spoiler" autocomplete="off" type="checkbox"><span>'

/** The checkbox and the inner span that the sanitizer's own `<label data-spoiler>` needs. */
function withSpoilerControls(html: string): string {
  return html
    .replaceAll('<label data-spoiler>', SPOILER_OPEN)
    .replaceAll('</label>', '</span></label>')
}

/** Cuts at the last space within `limit` characters, so no word, entity or character is split. */
function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  const space = cut.lastIndexOf(' ')
  return `${(space > 0 ? cut.slice(0, space) : cut.replace(/&[#a-z0-9]*$/i, '')).trimEnd()}...`
}

const INNERMOST_SPOILER = /<label data-spoiler>(?:(?!<label data-spoiler>)[\s\S])*?<\/label>/

/** Each spoiler, nested ones too, reads as "spoiler". */
function hideSpoilers(html: string): string {
  let out = html
  for (let before = ''; before !== out;) {
    before = out
    out = out.replace(INNERMOST_SPOILER, 'spoiler')
  }
  return out
}

/**
 * A name for a table: its first row's text, which for Reddit's markdown tables is the header.
 * Nested tables are left out, and a spoiler reads as "spoiler" so the name doesn't give it away.
 */
function tableName(table: string): string {
  const flat = table.slice('<table>'.length).replace(/<table>[\s\S]*?<\/table>/g, '')
  const row = /<tr>([\s\S]*?)<\/tr>/.exec(flat)?.[1] ?? ''
  const cells = [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)]
    .map((cell) =>
      hideSpoilers(cell[1]!)
        .replace(/<[^>]*>/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
  const text = cells.join(', ')
  return text ? `Table: ${shorten(text, 80).replaceAll('"', '&quot;')}` : 'Table'
}

/**
 * Wraps each outermost table in a keyboard scrollable region with a name. The input is the
 * sanitizer's own output, where a table tag is exactly `<table>` or `</table>`.
 */
function withTableScroll(html: string): string {
  let out = ''
  let depth = 0
  let start = 0
  let last = 0
  for (const tag of html.matchAll(/<table>|<\/table>/g)) {
    if (tag[0] === '<table>') {
      if (depth++ === 0) {
        out += html.slice(last, tag.index)
        start = tag.index
      }
    } else if (depth > 0 && --depth === 0) {
      const end = tag.index + tag[0].length
      const table = html.slice(start, end)
      out += `<div data-table-scroll="" role="region" tabindex="0" aria-label="${tableName(table)}">${table}</div>`
      last = end
    }
  }
  return out + html.slice(last)
}

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'hr',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'em',
    'strong',
    'del',
    'sup',
    'sub',
    'code',
    'pre',
    'blockquote',
    'ul',
    'ol',
    'li',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'span',
    'label',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    th: ['align'],
    td: ['align'],
    pre: ['tabindex'],
    label: ['data-spoiler'],
    ol: ['start'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  // Unknown tags (e.g. Reddit's wrapping <div class="md">) are dropped, but their text is kept.
  disallowedTagsMode: 'discard',
  transformTags: {
    th: alignedCell,
    td: alignedCell,
    a: rewriteLink,
    span: spoiler,
    pre: codeBlock,
    label: plainSpan,
  },
}

interface SanitizeOptions {
  /**
   * Turn bare media links into inline images and GIF loops (self text and
   * comments), using the thing's `media_metadata` for sizes.
   */
  inlineMedia?: {
    metadata: Record<string, unknown> | null | undefined
    /** Fit each GIF's size within this many pixels square (comments). */
    fitLoops?: number
  }
}

/** The only way Reddit HTML becomes `SafeHtml`. Null when nothing is left to show. */
export function sanitizeRedditHtml(
  html: string | null | undefined,
  options: SanitizeOptions = {},
): SafeHtml | null {
  if (!html) return null
  let clean = withSpoilerControls(withTableScroll(sanitizeHtml(html, OPTIONS))).trim()
  if (options.inlineMedia) {
    const { metadata, fitLoops } = options.inlineMedia
    clean = inlineMedia(clean, metadata, { fitLoops })
  }
  return clean === '' ? null : (clean as SafeHtml)
}
