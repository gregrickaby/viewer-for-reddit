import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { STORY_CATEGORIES } from '@/.storybook/categories'

const ROOT = join(process.cwd(), 'components/design')

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return files(path)
    return /\.(stories\.tsx|mdx)$/.test(entry.name) ? [path] : []
  })
}

/** The title a stories file gives its meta, or a docs page gives its `<Meta>`. */
function titleOf(path: string): string | undefined {
  const source = readFileSync(path, 'utf8')
  const pattern = path.endsWith('.mdx')
    ? /<Meta[^>]*\btitle="([^"]+)"/s
    : /preview\.meta\(\{\s*(?:\/\/[^\n]*\n\s*)*title:\s*'([^']+)'/
  return pattern.exec(source)?.[1]
}

describe('story titles', () => {
  const found = files(ROOT)

  it('finds the stories and docs pages', () => {
    expect(found.length).toBeGreaterThan(10)
  })

  it.each(found.map((path) => [path.slice(ROOT.length + 1), path]))(
    '%s is titled <Category>/<Name>, with a category from the list',
    (_name, path) => {
      const title = titleOf(path as string)
      expect(
        title,
        'it has no title, so the sidebar leaves it outside every category',
      ).toBeDefined()
      const [category, name, ...rest] = title!.split('/')
      expect(STORY_CATEGORIES as readonly string[]).toContain(category)
      expect(name?.trim()).toBeTruthy()
      expect(rest).toEqual([])
    },
  )

  it('sorts the sidebar by the same list', () => {
    const main = readFileSync(join(process.cwd(), '.storybook/main.ts'), 'utf8')
    expect(main).toContain('STORY_CATEGORIES')
  })
})
