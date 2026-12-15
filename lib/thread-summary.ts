/*
 * Builds the text a thread summary reads. Pure, so the island and its tests share it.
 */

import { plural } from '@/lib/format'
import type { CommentNode } from '@/lib/view-models'

/** Below this many readable comments on the page, a summary isn't worth the wait. */
export const SUMMARY_MIN_COMMENTS = 20

/** One long comment or post shouldn't crowd out the rest of the thread. */
const COMMENT_CHARS = 2000
const POST_CHARS = 4000
/** Each retry measures once; a thread that still doesn't fit after this many is a failure. */
const MAX_MEASURES = 6

export interface SummaryComment {
  author: string | null
  /** null when the subreddit hides scores. */
  score: number | null
  depth: number
  text: string
}

export interface SummarySource {
  title: string
  body: string
  /** In page order. */
  comments: SummaryComment[]
}

/** Comments with text, at every depth: what a summary could read. */
export function countSummarizable(nodes: CommentNode[]): number {
  let count = 0
  for (const node of nodes) {
    if (node.kind !== 'comment') continue
    if (node.comment.removal === null && node.comment.body) count++
    count += countSummarizable(node.replies)
  }
  return count
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/**
 * The thread as plain text, keeping the `keep` comments that matter most: top-level
 * before replies, then higher scores. The kept comments stay in page order.
 */
export function buildSummaryInput(source: SummarySource, keep: number): string {
  const ranked = source.comments
    .map((comment, index) => ({ comment, index }))
    .toSorted(
      (a, b) =>
        a.comment.depth - b.comment.depth ||
        (b.comment.score ?? 0) - (a.comment.score ?? 0) ||
        a.index - b.index,
    )
  const kept = new Set(ranked.slice(0, keep).map(({ index }) => index))

  const lines = [`Title: ${source.title}`]
  if (source.body) lines.push(`Post: ${clip(source.body, POST_CHARS)}`)
  lines.push('Comments:')
  source.comments.forEach((comment, index) => {
    if (!kept.has(index)) return
    const author = comment.author ? `u/${comment.author}` : '[deleted]'
    const score = comment.score === null ? '' : ` (${plural(comment.score, 'point')})`
    const indent = '  '.repeat(comment.depth)
    lines.push(`${indent}- ${author}${score}: ${clip(comment.text, COMMENT_CHARS)}`)
  })
  return lines.join('\n')
}

/**
 * The most comments that fit the model's input quota. Each miss shrinks the count by
 * how far over it went, so a long thread takes a few measurements, not one per comment.
 */
export async function fitSummaryInput(
  source: SummarySource,
  quota: number,
  measure: (input: string) => Promise<number>,
): Promise<{ input: string; kept: number }> {
  let kept = source.comments.length
  for (let tries = 0; tries < MAX_MEASURES && kept > 0; tries++) {
    const input = buildSummaryInput(source, kept)
    const usage = await measure(input)
    if (usage <= quota) return { input, kept }
    kept = Math.min(kept - 1, Math.floor(kept * (quota / usage) * 0.95))
  }
  throw new Error('The thread is over the summarizer input quota.')
}

/** Plain-text key points, one per line, without the bullets the model adds. */
export function parseKeyPoints(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[*\-•]|\d+\.)(?:\s+|$)/, '').trim())
    .filter(Boolean)
}
