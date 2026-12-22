import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadCsf } from 'storybook/internal/csf-tools'
import { describe, expect, it } from 'vitest'

import { STORY_CATEGORIES } from '@/.storybook/categories'
import { byDocsThenName } from '@/.storybook/story-sort'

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

  const named = found.map((path) => [path.slice(ROOT.length + 1), path] as const)

  it.each(named)('%s is titled <Category>/<Name>, with a category from the list', (_name, path) => {
    const title = titleOf(path)
    expect(title, 'it has no title, so the sidebar leaves it outside every category').toBeDefined()
    const [category, name, ...rest] = title!.split('/')
    expect(STORY_CATEGORIES as readonly string[]).toContain(category)
    expect(name?.trim()).toBeTruthy()
    expect(rest).toEqual([])
  })

  it('gives every file a title of its own', () => {
    const titles = found.map((path) => titleOf(path))
    expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([])
  })

  it.each(named.filter(([name]) => name.endsWith('.stories.tsx')))(
    '%s names each story once',
    (_name, path) => {
      const csf = loadCsf(readFileSync(path, 'utf8'), {
        fileName: path,
        makeTitle: (title) => title,
      }).parse()
      const names = csf.stories.map((story) => story.name)
      expect(names.length).toBeGreaterThan(0)
      expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([])
    },
  )

  it('sorts the sidebar by the same list', () => {
    const main = readFileSync(join(process.cwd(), '.storybook/main.ts'), 'utf8')
    expect(main).toContain('STORY_CATEGORIES')
  })
})

describe('story order inside a component', () => {
  const sorted = (entries: { type: 'docs' | 'story'; name: string }[]) =>
    entries.toSorted(byDocsThenName).map((entry) => entry.name)

  it('puts the docs page first', () => {
    expect(
      sorted([
        { type: 'story', name: 'Active' },
        { type: 'docs', name: 'Docs' },
      ]),
    ).toEqual(['Docs', 'Active'])
  })

  it('sorts stories A to Z, with numbers in number order', () => {
    const story = (name: string) => ({ type: 'story' as const, name })
    expect(sorted(['Page 10', 'open', 'Page 2', 'Closed'].map(story))).toEqual([
      'Closed',
      'open',
      'Page 2',
      'Page 10',
    ])
  })
})
