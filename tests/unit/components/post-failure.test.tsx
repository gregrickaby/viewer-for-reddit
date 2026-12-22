import { isValidElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import PostPage from '@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page'

/** The props of every element in a tree, without rendering any component. */
function propsIn(node: ReactNode): Record<string, unknown>[] {
  if (Array.isArray(node)) return node.flatMap(propsIn)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return [node.props, ...propsIn(node.props.children as ReactNode)]
}

describe('a post page whose read failed', () => {
  it('is all the page shows, so its title is the h1', () => {
    const page = PostPage({
      params: Promise.resolve({}),
      searchParams: Promise.resolve({}),
    } as never)
    const boundary = propsIn(page).find((props) => props.title === "Couldn't load this post")
    expect(boundary?.headingLevel).toBe(1)
  })
})
