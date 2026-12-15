import { describe, expect, it } from 'vitest'

import {
  buildSummaryInput,
  countSummarizable,
  fitSummaryInput,
  parseKeyPoints,
  type SummaryComment,
} from '@/lib/thread-summary'
import type { CommentNode, CommentView } from '@/lib/view-models'
import { html } from '@/tests/helpers/views'

function comment(id: string, overrides: Partial<CommentView> = {}): CommentNode {
  return {
    kind: 'comment',
    comment: { id, removal: null, body: html('<p>x</p>'), ...overrides } as CommentView,
    replies: [],
  }
}

const c = (author: string, score: number | null, depth: number, text: string): SummaryComment => ({
  author,
  score,
  depth,
  text,
})

describe('countSummarizable', () => {
  it('counts comments with a body at every depth, skipping removed ones and "more" links', () => {
    const nodes: CommentNode[] = [
      {
        ...comment('a'),
        replies: [comment('b'), comment('gone', { removal: 'deleted', body: null })],
      } as CommentNode,
      { kind: 'more', id: 'm', parentId: 't3_p', depth: 0, count: 4, children: ['x'] },
      comment('c'),
      comment('empty', { body: null }),
    ]
    expect(countSummarizable(nodes)).toBe(3)
  })
})

describe('buildSummaryInput', () => {
  const source = {
    title: 'Best pizza?',
    body: 'Looking for a slice.',
    comments: [
      c('alice', 3, 0, "Mario's on Main."),
      c('bob', 50, 1, 'Agreed, the crust.'),
      c('carol', 10, 0, 'Try the deli.'),
      c('dave', null, 0, 'Hidden score here.'),
    ],
  }

  it('keeps every comment in page order with its author and score', () => {
    const input = buildSummaryInput(source, 4)
    expect(input).toBe(
      [
        'Title: Best pizza?',
        'Post: Looking for a slice.',
        'Comments:',
        "- u/alice (3 points): Mario's on Main.",
        '  - u/bob (50 points): Agreed, the crust.',
        '- u/carol (10 points): Try the deli.',
        '- u/dave: Hidden score here.',
      ].join('\n'),
    )
  })

  it('drops replies before top-level comments, and lower scores first, when keeping fewer', () => {
    const input = buildSummaryInput(source, 2)
    expect(input).toContain('u/carol')
    expect(input).toContain('u/alice')
    expect(input).not.toContain('u/bob')
    expect(input).not.toContain('u/dave')
    expect(input.indexOf('u/alice')).toBeLessThan(input.indexOf('u/carol'))
  })

  it('leaves out the post line when there is no body, and caps a long comment', () => {
    const input = buildSummaryInput(
      { title: 'T', body: '', comments: [c('a', 1, 0, 'x'.repeat(5000))] },
      1,
    )
    expect(input).not.toContain('Post:')
    expect(input.length).toBeLessThan(2100)
    expect(input).toMatch(/x…$/)
  })
})

describe('fitSummaryInput', () => {
  const source = {
    title: 'T',
    body: '',
    comments: Array.from({ length: 100 }, (_, i) => c(`user${i}`, 100 - i, 0, 'word '.repeat(20))),
  }
  const measure = async (input: string) => input.length

  it('keeps every comment when the thread fits the quota', async () => {
    const fit = await fitSummaryInput(source, 1_000_000, measure)
    expect(fit.kept).toBe(100)
  })

  it('trims to fit the quota in a few measurements', async () => {
    let calls = 0
    const counted = async (input: string) => {
      calls++
      return input.length
    }
    const fit = await fitSummaryInput(source, 3000, counted)
    expect(fit.input.length).toBeLessThanOrEqual(3000)
    expect(fit.kept).toBeGreaterThan(20)
    expect(fit.kept).toBeLessThan(100)
    expect(calls).toBeLessThanOrEqual(4)
  })

  it('gives up when not even one comment fits', async () => {
    await expect(fitSummaryInput(source, 10, measure)).rejects.toThrow(/quota/)
  })
})

describe('parseKeyPoints', () => {
  it('splits plain-text key points into lines without their bullets', () => {
    expect(parseKeyPoints('* First point\n\n- Second point\n• Third\n1. Fourth\nFifth')).toEqual([
      'First point',
      'Second point',
      'Third',
      'Fourth',
      'Fifth',
    ])
  })

  it('keeps numbers and emphasis that only look like markers', () => {
    expect(parseKeyPoints('3.5 million users agree\n*Most* agree\n- 2. is a rank')).toEqual([
      '3.5 million users agree',
      '*Most* agree',
      '2. is a rank',
    ])
  })

  it('drops a bare marker that a streamed chunk ends on', () => {
    expect(parseKeyPoints('* One\n*')).toEqual(['One'])
    expect(parseKeyPoints('* One\n2.')).toEqual(['One'])
  })

  it('returns nothing for empty text', () => {
    expect(parseKeyPoints('  \n')).toEqual([])
  })
})
