import { Children, type ReactNode } from 'react'

/** Whether a slot draws anything: `false`, `null` and `[]` don't. */
export function hasContent(node: ReactNode): boolean {
  return Children.toArray(node).length > 0
}
