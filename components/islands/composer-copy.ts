/* Copy shared by the comment box island and the server-rendered composer (`ComposerForm`). */

/** Reddit's limit for comment bodies. */
export const COMMENT_MAX_CHARS = 10_000

export const EDIT_HINT = '⌘/Ctrl+Enter to save'

export function placeholderFor(parent: string): string {
  return parent.startsWith('t3_') ? 'What are your thoughts?' : 'Write a reply…'
}
