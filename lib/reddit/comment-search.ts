import 'server-only'

import sanitizeHtml from 'sanitize-html'

import type { CommentNode, CommentView, SafeHtml } from '@/lib/view-models'

/** A spoiler as `sanitizeRedditHtml` writes it, with no spoiler inside. */
const SPOILER = /<label data-spoiler="">(?:(?!<label data-spoiler)[\s\S])*?<\/label>/g

/** The end of a block: the words on either side of it are not one word. */
const BLOCK_END = /<\/(?:p|li|h[1-6]|pre|blockquote|td|th)>|<br\s*\/?>/g

/** What a comment says on screen, spoilers left out. The HTML is already sanitized. */
function textOf(body: SafeHtml): string {
  let html: string = body
  for (let before = ''; before !== html;) {
    before = html
    html = html.replace(SPOILER, ' ')
  }
  // The parser drops every tag and writes the text back with only these four entities.
  return sanitizeHtml(html.replace(BLOCK_END, ' '), { allowedTags: [], allowedAttributes: {} })
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
}

/**
 * The comments the page has read that hold every word of `query`, in the order the thread shows
 * them, and how many readable comments were searched. It calls nothing: a search of the whole
 * thread would replace this function.
 */
export function searchComments(
  nodes: CommentNode[],
  query: string,
): { matches: CommentView[]; searched: number } {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches: CommentView[] = []
  let searched = 0
  const visit = (list: CommentNode[]) => {
    for (const node of list) {
      if (node.kind !== 'comment') continue
      const { body, removal } = node.comment
      if (removal === null && body) {
        searched++
        const text = textOf(body).toLowerCase()
        if (words.every((word) => text.includes(word))) matches.push(node.comment)
      }
      visit(node.replies)
    }
  }
  visit(nodes)
  return { matches, searched }
}
