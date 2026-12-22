import 'server-only'

import type { CommentNode, MoreNode } from '@/lib/view-models'

/*
 * Expanding "load more" nodes on the server. The URL lists the
 * `more` ids the reader expanded, as `id` or `id.times` (lib/url-state.ts). Each time
 * entitles that node to `ROUNDS_PER_TIME` x `MAX_CHILDREN` more replies. Each call to
 * `/api/morechildren` fetches one batch and splices it into the tree in place. A page makes
 * at most `MAX_CALLS` of them, spent on the latest click (the last id) first. A node revealed
 * by an expansion isn't there to serve until that one loads, so its link lists what it sits
 * under just before it. A node that doesn't fit keeps its link, unless no click could load it.
 */

/** URL cap on expanded `more` ids, and Reddit's cap on children per call. */
const MAX_EXPANDED = 20
/** The most comment ids one `/api/morechildren` call takes. */
export const MAX_CHILDREN = 100
const ROUNDS_PER_TIME = 3
/** Calls to Reddit one page makes for all its expanded ids together. */
export const MAX_CALLS = 10

/** One fetched thing and the fullname of its parent (`t1_…` or `t3_…`). */
export interface FlatNode {
  parentId: string
  node: CommentNode
}

/** Resolves to null when Reddit refused the call: the `more` nodes then stay, to be tried again. */
type FetchChildren = (childIds: string[]) => Promise<FlatNode[] | null>

/** Returns the tree with the comments behind the asked-for `more` nodes filled in. */
export async function resolveMore(
  tree: CommentNode[],
  moreIds: readonly string[],
  fetchChildren: FetchChildren,
): Promise<CommentNode[]> {
  // Children each asked-for node may still fetch, the latest click first.
  const quota = new Map(
    moreIds
      .slice(-MAX_EXPANDED)
      .toReversed()
      .map((token) => {
        const [id = '', times = '1'] = token.split('.')
        return [id, Number(times) * ROUNDS_PER_TIME * MAX_CHILDREN]
      }),
  )
  const order = [...quota.keys()]
  let current = tree
  // For each node: the calls it was part of, the children it got, and the calls it took to
  // reveal it.
  const calls = new Map<string, number>()
  const got = new Map<string, number>()
  const cost = new Map<string, number>()
  const add = (map: Map<string, number>, id: string, by: number) =>
    map.set(id, (map.get(id) ?? 0) + by)

  for (let call = 0; call < MAX_CALLS; call += 1) {
    const targets = findMore(current, quota).toSorted(
      (a, b) => order.indexOf(a.id) - order.indexOf(b.id),
    )
    if (targets.length === 0) break

    const childIds: string[] = []
    // Resolved `more` id → children left for a later round (Reddit takes 100 per call).
    const resolving = new Map<string, string[]>()
    const batch = new Map<string, number>()
    for (const target of targets) {
      const left = quota.get(target.id)!
      const room = Math.min(MAX_CHILDREN - childIds.length, left)
      if (room === 0) break
      const taken = target.children.slice(0, room)
      childIds.push(...taken)
      resolving.set(target.id, target.children.slice(room))
      quota.set(target.id, left - taken.length)
      add(calls, target.id, 1)
      batch.set(target.id, taken.length)
    }

    const flat = await fetchChildren(childIds)
    if (!flat) break
    for (const [id, taken] of batch) add(got, id, taken)
    current = splice(current, resolving, assemble(flat), (target, revealed) => {
      const under = [...(target.under ?? []), target.id]
      const toReveal = (cost.get(target.id) ?? 0) + calls.get(target.id)!
      eachMore(revealed, (node) => {
        node.under = under
        cost.set(node.id, toReveal)
      })
    })
  }

  // Clicked next, a node is served as soon as what it sits under has loaded, so this is the
  // most it can ever get.
  eachMore(current, (node) => {
    const most = (MAX_CALLS - (cost.get(node.id) ?? 0)) * MAX_CHILDREN
    if (node.children.length > 0 && (got.get(node.id) ?? 0) >= most) node.spent = true
  })

  return current
}

/** Every `more` node in the tree, in document order. */
function eachMore(nodes: CommentNode[], visit: (node: MoreNode) => void): void {
  for (const node of nodes) {
    if (node.kind === 'more') visit(node)
    else eachMore(node.replies, visit)
  }
}

/** `more` nodes in the tree that may still be expanded, in document order. */
function findMore(nodes: CommentNode[], quota: ReadonlyMap<string, number>): MoreNode[] {
  const found: MoreNode[] = []
  eachMore(nodes, (node) => {
    if ((quota.get(node.id) ?? 0) > 0 && node.children.length > 0) found.push(node)
  })
  return found
}

/**
 * Builds subtrees from Reddit's flat, depth-first list: each thing is attached
 * to its parent when the parent is also in the list. Returns the roots grouped
 * by parent fullname, in Reddit's order.
 */
function assemble(flat: FlatNode[]): Map<string, CommentNode[]> {
  const byFullname = new Map<string, Extract<CommentNode, { kind: 'comment' }>>()
  for (const { node } of flat) {
    if (node.kind === 'comment') byFullname.set(node.comment.fullname, node)
  }

  const roots = new Map<string, CommentNode[]>()
  for (const { parentId, node } of flat) {
    const parent = byFullname.get(parentId)
    if (parent) parent.replies.push(node)
    else roots.set(parentId, [...(roots.get(parentId) ?? []), node])
  }
  return roots
}

/** Replaces each resolved `more` node with the fetched subtrees under the same parent. */
function splice(
  nodes: CommentNode[],
  resolving: ReadonlyMap<string, string[]>,
  fetched: Map<string, CommentNode[]>,
  reveal: (target: MoreNode, revealed: CommentNode[]) => void,
): CommentNode[] {
  return nodes.flatMap((node): CommentNode[] => {
    if (node.kind === 'more') {
      const leftover = resolving.get(node.id)
      if (!leftover) return [node]
      const subtrees = fetched.get(node.parentId) ?? []
      // Claim them, so a second `more` under the same parent doesn't repeat them.
      fetched.delete(node.parentId)
      reveal(node, subtrees)
      return leftover.length > 0
        ? [...subtrees, { ...node, count: leftover.length, children: leftover }]
        : subtrees
    }
    return [{ ...node, replies: splice(node.replies, resolving, fetched, reveal) }]
  })
}
