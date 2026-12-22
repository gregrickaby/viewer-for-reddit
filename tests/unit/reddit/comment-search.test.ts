import { describe, expect, it } from 'vitest'

import { searchComments } from '@/lib/reddit/comment-search'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import type { CommentNode, CommentView, SafeHtml } from '@/lib/view-models'

function commentView(overrides: Partial<CommentView>): CommentView {
  return {
    id: 'c',
    fullname: 't1_c',
    postFullname: 't3_abc',
    author: 'alice',
    body: null,
    createdUtc: 1_700_000_000,
    editedUtc: null,
    score: 1,
    scoreHidden: false,
    likes: 0,
    saved: false,
    flags: {
      stickied: false,
      locked: false,
      archived: false,
      isSubmitter: false,
      collapsed: false,
    },
    distinguished: null,
    removal: null,
    flair: null,
    permalink: '/r/pics/comments/abc/a_post/c',
    depth: 0,
    context: null,
    mine: false,
    bodyMarkdown: null,
    ...overrides,
  }
}

function node(
  id: string,
  text: string,
  overrides: Partial<CommentView> = {},
  replies: CommentNode[] = [],
): CommentNode {
  const comment = commentView({ id, body: sanitizeRedditHtml(text), ...overrides })
  return { kind: 'comment', comment, replies }
}

const ids = (nodes: CommentNode[], q: string) =>
  searchComments(nodes, q).matches.map((comment) => comment.id)

describe('searchComments', () => {
  it('finds matches at any depth, in the order the thread shows them', () => {
    const nodes = [
      node('a', '<p>nothing</p>', {}, [node('b', '<p>A Fern here</p>')]),
      node('c', '<p>ferns again</p>'),
    ]
    expect(ids(nodes, 'fern')).toEqual(['b', 'c'])
  })

  it('needs every word, in any order and case', () => {
    const nodes = [node('a', '<p>The pot is too small</p>'), node('b', '<p>Small leaves</p>')]
    expect(ids(nodes, 'SMALL pot')).toEqual(['a'])
  })

  it('reads the text a person sees, not the markup', () => {
    const nodes = [
      node('a', '<p><a href="https://example.com/secret">link</a></p>'),
      node('b', '<p>Tom &amp; &quot;Jerry&quot; &lt;3</p>'),
      node('c', '<p>one</p><p>two</p>'),
    ]
    expect(ids(nodes, 'secret')).toEqual([])
    expect(ids(nodes, 'href')).toEqual([])
    expect(ids(nodes, '& "jerry" <3')).toEqual(['b'])
    expect(ids(nodes, 'onetwo')).toEqual([])
  })

  it('leaves no part of a nested, split or unclosed tag in the text', () => {
    const nodes = [
      node('a', '', { body: '<p><scr<script>ipt>one</p>' as SafeHtml }),
      node('b', '', { body: '<p>two <script</p>' as SafeHtml }),
    ]
    expect(ids(nodes, '<script')).toEqual([])
    expect(ids(nodes, 'one')).toEqual(['a'])
    expect(ids(nodes, 'two')).toEqual(['b'])
  })

  it('reads typed comparisons and entities as they were written', () => {
    const nodes = [node('a', '<p>a &lt; b &gt; c, type &amp;lt; or &amp;amp;</p>')]
    expect(ids(nodes, 'a < b > c, &lt; &amp;')).toEqual(['a'])
  })

  it('leaves spoilers out', () => {
    const nodes = [node('a', '<p>He <span class="md-spoiler-text">wins</span> it</p>')]
    expect(ids(nodes, 'wins')).toEqual([])
    expect(ids(nodes, 'it')).toEqual(['a'])
  })

  it('never matches a deleted or removed comment, and still reads its replies', () => {
    const nodes = [
      node('a', '<p>fern</p>', { removal: 'deleted' }, [node('b', '<p>fern</p>')]),
      node('c', '<p>fern</p>', { removal: 'removed' }),
      node('d', '', { body: null }),
    ]
    expect(searchComments(nodes, 'fern')).toMatchObject({ searched: 1, matches: [{ id: 'b' }] })
  })

  it('counts what it searched, not the more links', () => {
    const more: CommentNode = {
      kind: 'more',
      id: 'm',
      parentId: 't3_abc',
      depth: 0,
      count: 5,
      children: ['x'],
    }
    expect(searchComments([node('a', '<p>x</p>'), more], 'zzz')).toEqual({
      matches: [],
      searched: 1,
    })
  })
})
