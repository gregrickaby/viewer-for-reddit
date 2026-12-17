import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { LEVEL_ORDER, STORY_CATEGORIES } from '@/.storybook/categories'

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
    '%s is titled <Category>/<Name>[/<Folder>], with a category from the list',
    (_name, path) => {
      const title = titleOf(path as string)
      expect(
        title,
        'it has no title, so the sidebar leaves it outside every category',
      ).toBeDefined()
      const [category, name, ...rest] = title!.split('/')
      expect(STORY_CATEGORIES as readonly string[]).toContain(category)
      expect(name?.trim()).toBeTruthy()
      expect(rest.length).toBeLessThanOrEqual(1)
      for (const part of rest) expect(part.trim()).toBeTruthy()
    },
  )

  /** The folders each component's stories are filed under, by `<Category>/<Name>`. */
  function foldersByComponent() {
    const folders = new Map<string, Set<string>>()
    for (const path of found) {
      const [category, name, folder] = titleOf(path)!.split('/')
      const key = `${category}/${name}`
      const entry = folders.get(key) ?? new Set<string>()
      if (folder) entry.add(folder)
      folders.set(key, entry)
    }
    return folders
  }

  it('uses a third title level only for a component with more than one folder', () => {
    for (const [component, folders] of foldersByComponent()) {
      expect(
        folders.size === 0 || folders.size > 1,
        `${component} has one folder (${[...folders].join(', ')}): put its stories directly under it`,
      ).toBe(true)
    }
  })

  it('files each component under the level the sidebar order lists it in', () => {
    // Atoms can't be split into smaller design components, molecules combine a few parts for one
    // job, organisms are a full section of a screen. The order lists name each level's pieces.
    const listed = (level: string) =>
      (LEVEL_ORDER[level] ?? []).filter((entry): entry is string => typeof entry === 'string')
    for (const component of foldersByComponent().keys()) {
      const [level, name] = component.split('/') as [string, string]
      if (level === 'Tests' || level === 'Templates' || level === 'Pages') continue
      if (level === 'Foundations') continue
      expect(listed(level), `${name} is not listed under ${level} in LEVEL_ORDER`).toContain(name)
    }
  })

  it('lists the Post card folders in the sidebar order', () => {
    const order = LEVEL_ORDER.Organisms!
    const folders = order[order.indexOf('Post card') + 1]
    expect(Array.isArray(folders)).toBe(true)
    const listed = (folders as string[]).filter((folder) => folder !== '*')
    const used = foldersByComponent().get('Organisms/Post card') ?? new Set<string>()
    expect([...used].sort()).toEqual([...listed].sort())
  })

  it('sorts the sidebar by the same list', () => {
    const main = readFileSync(join(process.cwd(), '.storybook/main.ts'), 'utf8')
    expect(main).toContain('STORY_CATEGORIES')
  })
})
