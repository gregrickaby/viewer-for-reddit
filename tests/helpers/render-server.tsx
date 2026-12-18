import type { ReactNode } from 'react'
import { prerender } from 'react-dom/static'

/**
 * Renders a server tree to HTML, waiting for async Server Components and every Suspense
 * boundary to settle, so tests see the final content instead of fallbacks.
 */
export async function renderServer(
  node: ReactNode,
  options: {
    /** Bytes a finished boundary may add inline. `Infinity` keeps a big page from streaming its boundaries after the shell. */
    progressiveChunkSize?: number
  } = {},
): Promise<string> {
  const { prelude } = await prerender(<>{node}</>, options)
  return new Response(prelude).text()
}
