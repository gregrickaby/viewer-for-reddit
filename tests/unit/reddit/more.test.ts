import { describe, expect, it, vi } from 'vitest'

import { MAX_CALLS, MAX_CHILDREN, resolveMore, type FlatNode } from '@/lib/reddit/more'
import type { CommentNode, CommentView, MoreNode } from '@/lib/view-models'

const comment = (id: string, replies: CommentNode[] = []): CommentNode => ({
  kind: 'comment',
  comment: { id, fullname: `t1_${id}` } as CommentView,
  replies,
})
const more = (id: string, parentId: string, children: string[]): CommentNode => ({
  kind: 'more',
  id,
  parentId,
  depth: 1,
  count: children.length,
  children,
})
const flat = (parentId: string, node: CommentNode): FlatNode => ({ parentId, node })

/** Comment ids in document order, with `more:<id>` for placeholders. */
function outline(nodes: CommentNode[]): string[] {
  return nodes.flatMap((node) =>
    node.kind === 'more'
      ? [`more:${node.id}`]
      : [node.comment.id, ...outline(node.replies).map((id) => `  ${id}`)],
  )
}

describe('resolveMore', () => {
  it('leaves the tree alone when nothing is expanded', async () => {
    const fetchChildren = vi.fn()
    const tree = [comment('a', [more('m1', 't1_a', ['b'])])]
    expect(await resolveMore(tree, [], fetchChildren)).toBe(tree)
    expect(await resolveMore(tree, ['other'], fetchChildren)).toBe(tree)
    expect(fetchChildren).not.toHaveBeenCalled()
  })

  it('splices fetched replies in place and assembles nested ones', async () => {
    const tree = [comment('a', [comment('x'), more('m1', 't1_a', ['b', 'c', 'd'])]), comment('z')]
    const fetchChildren = vi.fn(async () => [
      flat('t1_a', comment('b')),
      flat('t1_b', comment('c')),
      flat('t1_a', comment('d')),
    ])
    const result = await resolveMore(tree, ['m1'], fetchChildren)
    expect(fetchChildren).toHaveBeenCalledWith(['b', 'c', 'd'])
    expect(outline(result)).toEqual(['a', '  x', '  b', '    c', '  d', 'z'])
  })

  it('resolves several placeholders in one call and keeps others', async () => {
    const tree = [
      comment('a', [more('m1', 't1_a', ['b'])]),
      comment('c', [more('m2', 't1_c', ['d'])]),
      more('m3', 't3_post', ['e']),
    ]
    const fetchChildren = vi.fn(async () => [
      flat('t1_a', comment('b')),
      flat('t1_c', comment('d')),
    ])
    const result = await resolveMore(tree, ['m1', 'm2'], fetchChildren)
    expect(fetchChildren).toHaveBeenCalledOnce()
    expect(outline(result)).toEqual(['a', '  b', 'c', '  d', 'more:m3'])
  })

  it('follows newly revealed placeholders that were also expanded', async () => {
    const tree = [comment('a', [more('m1', 't1_a', ['b'])])]
    const fetchChildren = vi
      .fn()
      .mockResolvedValueOnce([flat('t1_a', comment('b')), flat('t1_b', more('m2', 't1_b', ['c']))])
      .mockResolvedValueOnce([flat('t1_b', comment('c'))])
    const result = await resolveMore(tree, ['m1', 'm2'], fetchChildren)
    expect(fetchChildren).toHaveBeenCalledTimes(2)
    expect(outline(result)).toEqual(['a', '  b', '    c'])
  })

  it('takes at most 100 children per call and keeps the rest for the next round', async () => {
    const ids = Array.from({ length: MAX_CHILDREN + 30 }, (_, i) => `k${i}`)
    const tree = [more('big', 't3_post', ids)]
    const fetchChildren = vi.fn(async (children: string[]) =>
      children.map((id) => flat('t3_post', comment(id))),
    )
    const result = await resolveMore(tree, ['big'], fetchChildren)
    expect(fetchChildren.mock.calls.map(([children]) => children.length)).toEqual([100, 30])
    expect(result).toHaveLength(130)
  })

  it('stops after three rounds and leaves any remainder as a placeholder', async () => {
    const ids = Array.from({ length: MAX_CHILDREN * 4 }, (_, i) => `k${i}`)
    const tree = [more('huge', 't3_post', ids)]
    const fetchChildren = vi.fn(async (children: string[]) =>
      children.map((id) => flat('t3_post', comment(id))),
    )
    const result = await resolveMore(tree, ['huge'], fetchChildren)
    expect(fetchChildren).toHaveBeenCalledTimes(3)
    const last = result.at(-1)!
    expect(last).toMatchObject({ kind: 'more', id: 'huge', count: 100 })
  })

  it('does not repeat a subtree for a second placeholder under the same parent', async () => {
    const tree = [comment('a', [more('m1', 't1_a', ['b']), more('m2', 't1_a', ['c'])])]
    const fetchChildren = vi.fn(async () => [
      flat('t1_a', comment('b')),
      flat('t1_a', comment('c')),
    ])
    const result = await resolveMore(tree, ['m1', 'm2'], fetchChildren)
    expect(outline(result)).toEqual(['a', '  b', '  c'])
  })

  it('ignores continue-this-thread markers, which have no children', async () => {
    const tree = [comment('a', [more('deep', 't1_a', [])])]
    const fetchChildren = vi.fn()
    await resolveMore(tree, ['deep'], fetchChildren)
    expect(fetchChildren).not.toHaveBeenCalled()
  })
})

describe('a leftover expanded again', () => {
  const ids = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${prefix}${i}`)
  const fetchAll = vi.fn(async (children: string[]) =>
    children.map((id) => flat('t3_post', comment(id))),
  )
  const shown = (nodes: CommentNode[]) => nodes.filter((node) => node.kind === 'comment').length

  it('loads three rounds more each time it is asked', async () => {
    const tree = [more('huge', 't3_post', ids('k', 800))]
    expect(shown(await resolveMore(tree, ['huge'], fetchAll))).toBe(300)
    expect(shown(await resolveMore(tree, ['huge.2'], fetchAll))).toBe(600)
    const all = await resolveMore(tree, ['huge.3'], fetchAll)
    expect(shown(all)).toBe(800)
    expect(all.at(-1)!.kind).toBe('comment')
  })

  it('leaves room for every expanded node, whatever comes before it', async () => {
    const tree = [more('first', 't3_post', ids('a', 500)), more('next', 't3_post', ['z'])]
    const result = await resolveMore(tree, ['first', 'next'], fetchAll)
    expect(outline(result)).toContain('z')
  })
})

describe('the calls one page may make', () => {
  const huge = (id: string) =>
    more(
      id,
      't3_post',
      Array.from({ length: 5000 }, (_, i) => `${id}-${i}`),
    )
  const fetcher = () =>
    vi.fn(async (children: string[]) => children.map((id) => flat('t3_post', comment(id))))
  const left = (nodes: CommentNode[]) =>
    Object.fromEntries(
      nodes.flatMap((node) => (node.kind === 'more' ? [[node.id, node.count]] : [])),
    )

  it('stops at ten, however often one node was asked for', async () => {
    const fetchChildren = fetcher()
    const result = await resolveMore([huge('a')], ['a.99'], fetchChildren)
    expect(fetchChildren).toHaveBeenCalledTimes(MAX_CALLS)
    expect(left(result)).toEqual({ a: 4000 })
  })

  it('stops at ten across twenty ids, serving the latest first', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => `n${i}`)
    const fetchChildren = fetcher()
    const result = await resolveMore(ids.map(huge), ids, fetchChildren)
    expect(fetchChildren).toHaveBeenCalledTimes(MAX_CALLS)
    // The last three clicks use 300, 300 and 300, and the one before them the rest.
    expect(left(result)).toMatchObject({ n19: 4700, n18: 4700, n17: 4700, n16: 4900, n0: 5000 })
  })

  it('shares the ten between nodes asked for different numbers of times', async () => {
    const fetchChildren = fetcher()
    const result = await resolveMore(
      [huge('a'), huge('b'), huge('c')],
      ['a.4', 'b', 'c.2'],
      fetchChildren,
    )
    expect(fetchChildren).toHaveBeenCalledTimes(MAX_CALLS)
    expect(left(result)).toEqual({ c: 4400, b: 4700, a: 4900 })
  })
})

describe('a node revealed by another expansion', () => {
  const ids = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${prefix}${i}`)
  // `a` holds 100 replies, the first with more under it; `b` holds 900.
  const tree = () => [more('a', 't3_post', ids('a', 100)), more('b', 't3_post', ids('b', 900))]
  // `n0` answers `a0`, and `n20` answers `n0`; everything else answers the post.
  const PARENTS: Record<string, string> = { n0: 't1_a0', n20: 't1_n0' }
  const reply = (id: string) => flat(PARENTS[id] ?? 't3_post', comment(id))
  const fetcher = (hidden: Record<string, FlatNode[]>) =>
    vi.fn(async (children: string[]) =>
      children.flatMap((id) => [reply(id), ...(hidden[id] ?? [])]),
    )
  const under = (parent: string, id: string, children: string[]) => ({
    [parent]: [flat(`t1_${parent}`, more(id, `t1_${parent}`, children))],
  })
  const find = (nodes: CommentNode[], id: string): MoreNode | undefined => {
    for (const node of nodes) {
      if (node.kind === 'more') {
        if (node.id === id) return node
      } else {
        const found = find(node.replies, id)
        if (found) return found
      }
    }
    return undefined
  }

  it('says which listed ids it sits under', async () => {
    const result = await resolveMore(tree(), ['a', 'b.3'], fetcher(under('a0', 'n', ['n0'])))
    expect(find(result, 'n')!.under).toEqual(['a'])
    expect(find(result, 'n')!.spent).toBeFalsy()
  })

  it('loads when clicked, with its ancestor listed just before it', async () => {
    const result = await resolveMore(tree(), ['b.3', 'a', 'n'], fetcher(under('a0', 'n', ['n0'])))
    expect(outline(result)).toContain('  n0')
    expect(find(result, 'n')).toBeUndefined()
  })

  it('loads through two levels of nesting', async () => {
    const hidden = { ...under('a0', 'n', ['n0']), ...under('n0', 'n2', ['n20']) }
    const fetchChildren = vi.fn(async (children: string[]) =>
      children.flatMap((id) => [reply(id), ...(hidden[id] ?? [])]),
    )
    const result = await resolveMore(tree(), ['b.3', 'a', 'n', 'n2'], fetchChildren)
    expect(find(result, 'n2')).toBeUndefined()
    expect(outline(result)).toContain('    n20')
    expect(fetchChildren.mock.calls.length).toBeLessThanOrEqual(MAX_CALLS)
  })

  it('still ends within ten calls for an id that never appears', async () => {
    const fetchChildren = fetcher({})
    const result = await resolveMore(tree(), ['a', 'b.4', 'gone'], fetchChildren)
    expect(fetchChildren).toHaveBeenCalledTimes(MAX_CALLS)
    expect(outline(result)).toContain('b0')
  })

  it('is spent when its ancestor takes every call', async () => {
    const hidden = under('h999', 'n', ['n0'])
    const result = await resolveMore(
      [more('h', 't3_post', ids('h', 2000))],
      ['h.4'],
      fetcher(hidden),
    )
    expect(find(result, 'n')!.spent).toBe(true)
    expect(find(result, 'h')!.spent).toBe(true)
  })

  it('is not spent when a call was refused, or another click would give it more calls', async () => {
    const refused = await resolveMore(tree(), ['b.4'], async () => null)
    expect(find(refused, 'b')!.spent).toBeFalsy()
    const earlier = await resolveMore(
      [more('x', 't3_post', ids('x', 2000)), more('y', 't3_post', ids('y', 100))],
      ['x.4', 'y'],
      fetcher({}),
    )
    expect(find(earlier, 'x')!.spent).toBeFalsy()
  })
})
