import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Locator, Page } from '@playwright/test'

import { expect, signIn, test } from './fixtures'

/*
 * Home leaves out the styles it doesn't show on its first load, and everything it does show,
 * then or later, is still styled (#894).
 */

const COMMENT_MODULES = ['comment', 'activity-comment', 'comment-box']

/** The class names a CSS module's source defines. */
function sourceClasses(name: string): string[] {
  const file = path.join(process.cwd(), 'components/design/comments', `${name}.module.css`)
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...new Set(Array.from(css.matchAll(/\.([A-Za-z][\w-]*)/g), (match) => match[1]!))]
}

/**
 * The comment modules whose rules are in these styles. A production build names a class
 * `.<hash>_<name>`, with one six-character hash for each module and no file name, so a module is
 * known by its set of class names.
 */
function commentModulesIn(css: string): string[] {
  const modules = new Map<string, Set<string>>()
  for (const [, hash, name] of css.matchAll(/\.([\w-]{6})_([A-Za-z][\w-]*)/g)) {
    modules.set(hash!, (modules.get(hash!) ?? new Set()).add(name!))
  }
  // The folder holds them all, so a module that moves or goes fails here and not in silence.
  const files = readdirSync(path.join(process.cwd(), 'components/design/comments'))
  return COMMENT_MODULES.filter((module) => {
    expect(files).toContain(`${module}.module.css`)
    const source = sourceClasses(module)
    return [...modules.values()].some(
      (built) =>
        built.size >= source.length * 0.8 && [...built].every((name) => source.includes(name)),
    )
  })
}

/**
 * The text of the stylesheets the document links after load: those that held back the first paint,
 * and those streamed in with a Suspense boundary, which hold back what the boundary shows.
 */
async function linkedStylesheets(page: Page) {
  await page.waitForLoadState('load')
  return page.evaluate(async () => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
    const texts = await Promise.all(links.map(async (link) => (await fetch(link.href)).text()))
    return { count: links.length, css: texts.join('\n') }
  })
}

const PROPERTIES = [
  'display',
  'position',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'color',
  'background-color',
  'padding',
  'margin',
  'border-width',
  'border-style',
  'border-color',
  'border-radius',
  'gap',
]

/** Computed styles of an element and everything in it, in document order. */
function stylesOf(root: Locator) {
  return root.evaluate(
    (element, properties) =>
      // Server-rendered forms carry hidden fields that forms drawn in the browser don't.
      [element, ...element.querySelectorAll('*:not(input[type="hidden"])')].map((node) => {
        const style = getComputedStyle(node)
        return [
          node.tagName,
          ...properties
            // next/image draws a picture in a transparent color until it fails to load, and these
            // pictures are blocked, so when that shows is down to timing.
            .filter((property) => node.tagName !== 'IMG' || !/^(border-)?color$/.test(property))
            .map((property) => `${property}: ${style.getPropertyValue(property)}`),
        ]
      }),
    PROPERTIES,
  )
}

/** Whether the page's stylesheets change how the element looks from the browser's default. */
function isStyled(target: Locator) {
  return target.evaluate((element, properties) => {
    const read = () => {
      const style = getComputedStyle(element)
      return properties.map((property) => style.getPropertyValue(property)).join(';')
    }
    const styled = read()
    const sheets = [...document.styleSheets].filter((sheet) => !sheet.disabled)
    for (const sheet of sheets) sheet.disabled = true
    const bare = read()
    for (const sheet of sheets) sheet.disabled = false
    return styled !== bare
  }, PROPERTIES)
}

/**
 * Expects a rule in the page's stylesheets for every CSS module class on the element and in it.
 * Comparing two elements, or one against the browser's default, misses a module's file that
 * never loaded: global rules still apply, and both elements go without.
 */
async function expectModuleStyles(target: Locator) {
  await expect(async () => {
    const { used, missing } = await target.evaluate((element) => {
      const ruled = new Set<string>()
      const collect = (rules: CSSRuleList) => {
        for (const rule of rules) {
          if (rule instanceof CSSStyleRule) {
            for (const [, name] of rule.selectorText.matchAll(/\.([\w-]+)/g)) ruled.add(name!)
          }
          if ('cssRules' in rule) collect(rule.cssRules as CSSRuleList)
        }
      }
      for (const sheet of document.styleSheets) {
        // A file that failed to load is listed, but reading its rules throws.
        try {
          collect(sheet.cssRules)
        } catch {}
      }
      const used = [element, ...element.querySelectorAll('*')]
        .flatMap((node) => [...node.classList])
        .filter((name) => /^[\w-]{6}_[A-Za-z][\w-]*$/.test(name))
      return { used: used.length, missing: [...new Set(used.filter((name) => !ruled.has(name)))] }
    })
    expect(used).toBeGreaterThan(0)
    expect(missing).toEqual([])
  }).toPass()
}

test("Home's first load leaves out the comment styles", async ({ signedIn: page }) => {
  await page.goto('/home')
  await expect(page.locator('main article').first()).toBeVisible()
  const home = await linkedStylesheets(page)
  expect(home.count).toBeGreaterThan(0)

  // The same matcher finds each module where its comments show, so a miss on Home means something.
  await page.goto('/r/pics/comments/e2ereplies/replies_thread')
  await expect(page.locator('#comments article').first()).toBeVisible()
  const post = commentModulesIn((await linkedStylesheets(page)).css)
  expect(post).toEqual(expect.arrayContaining(['comment', 'comment-box']))
  await page.goto('/user/spez')
  await expect(page.locator('main article').first()).toBeVisible()
  expect(commentModulesIn((await linkedStylesheets(page)).css)).toContain('activity-comment')

  expect(commentModulesIn(home.css)).toEqual([])
})

test('Posts added by scrolling have their styles', async ({ signedIn: page, mock }) => {
  // Twice the samples, so the second page repeats posts from the first.
  await mock.control({ feedCopies: 2 })
  await page.goto('/home')
  const firstPage = page.locator('main ol:not([data-later-page]) > li[data-fullname] article')
  const appended = page.locator('main ol[data-later-page] > li[data-fullname] article')
  await expect(firstPage.first()).toBeVisible()
  await page.mouse.move(640, 400)
  await expect(async () => {
    await page.mouse.wheel(0, 4000)
    await expect(appended.first()).toBeAttached({ timeout: 500 })
  }).toPass()

  const titles = await firstPage.locator('h2').allTextContents()
  const repeats = await appended.locator('h2').allTextContents()
  const repeat = repeats.findIndex((title) => titles.includes(title))
  expect(repeat).toBeGreaterThanOrEqual(0)
  const before = firstPage.nth(titles.indexOf(repeats[repeat]!))
  const after = appended.nth(repeat)

  await expectModuleStyles(before)
  await expectModuleStyles(after)
  await page.mouse.move(0, 0)
  await expect(async () => {
    await after.scrollIntoViewIfNeeded()
    const added = await stylesOf(after)
    await before.scrollIntoViewIfNeeded()
    expect(added).toEqual(await stylesOf(before))
  }).toPass()
})

test('A post opened from Home has its styles', async ({ signedIn: page }) => {
  await page.locator('main article h2 a').first().click()
  await expect(page).toHaveURL(/\/comments\//)

  /** The comment box and the first comment. */
  const parts = async (root: Locator) => {
    const comment = root.locator('#comments article').first()
    const box = root.locator('form:has(textarea)').first()
    await expect(comment).toBeVisible()
    await expect(box).toBeVisible()
    await page.mouse.move(0, 0)
    return { comment, box }
  }
  const read = async ({ comment, box }: Awaited<ReturnType<typeof parts>>) => ({
    comment: await stylesOf(comment),
    box: await stylesOf(box),
  })

  const opened = await parts(page.locator('[data-post-stack]'))
  await expectModuleStyles(opened.comment)
  await expectModuleStyles(opened.box)
  let over: Awaited<ReturnType<typeof read>> | undefined
  // Read once two reads in a row agree, so a transition or late hydration has finished.
  await expect(async () => {
    const previous = over
    over = await read(opened)
    expect(over).toEqual(previous)
  }).toPass()

  await page.reload()
  await expect(page.locator('[data-post-stack] article')).toHaveCount(0)
  const full = await parts(page.locator('main'))
  await expectModuleStyles(full.comment)
  await expectModuleStyles(full.box)
  await expect(async () => expect(await read(full)).toEqual(over)).toPass()
})

test("Without JavaScript, Home's posts and header are styled @nojs", async ({ page, mock }) => {
  void mock
  await signIn(page)
  // Without JavaScript the posts stay in the segments React streams outside `main`.
  const post = page.getByRole('article').first()
  await expect(post).toBeVisible()
  expect(await isStyled(post)).toBe(true)
  await expectModuleStyles(post)
  const header = page.getByRole('banner')
  await expect(header).toBeVisible()
  expect(await isStyled(header)).toBe(true)
  await expectModuleStyles(header)
})
