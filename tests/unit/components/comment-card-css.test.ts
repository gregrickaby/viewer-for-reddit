import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(
  fileURLToPath(new URL('../../../components/feed/comment-card.module.css', import.meta.url)),
  'utf8',
)

describe('the comment card', () => {
  it('holds its column to the card, so a wide code block scrolls inside itself', () => {
    const card = /^\s*\.card\s*\{([^}]*)\}/m.exec(css)![1]!
    expect(card).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\);/)
  })
})
