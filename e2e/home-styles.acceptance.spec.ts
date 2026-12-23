import type { Locator } from '@playwright/test'

import { expect, signIn, test } from './fixtures'

/*
 * Home's posts, posts added by scrolling, a post opened from Home, and Home without JavaScript
 * are styled.
 */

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
        .filter((name) => /^_?[\w-]{6}_[A-Za-z][\w-]*$/.test(name))
      return { used: used.length, missing: [...new Set(used.filter((name) => !ruled.has(name)))] }
    })
    expect(used).toBeGreaterThan(0)
    expect(missing).toEqual([])
  }).toPass()
}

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
  await expectModuleStyles(page.locator('main ol[data-later-page]').first())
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
  await expectModuleStyles(page.locator('[data-post-stack]'))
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
