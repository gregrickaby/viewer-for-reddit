/*
 * QA for the full-screen picture viewer, in WebKit (iPhone settings, 375px) and Chromium at
 * 375px (touch), 768px, and 1280px, light and dark. Per run it checks:
 *   1. a feed photo opens one dialog that covers the screen, with the picture whole and not
 *      upscaled, and a close button of at least 44px that is fully on screen
 *   2. the close button, Back and Escape each close it: no #lightbox, scroll within 2px,
 *      focus back on the link
 *   3. the close button, then Forward: nothing opens and no #lightbox is left
 *   4. a gallery opens on the picture tapped, and pictures more than 3 away are not requested
 *   5. a post opened over the feed: Back closes only the viewer, the next Back returns to the
 *      feed at the same spot (and on touch the post scrolls on its own, docs/adr/0004)
 *   6. a comment picture (the mock's e2epic thread) opens, and the comment doesn't fold
 *   7. the page never scrolls sideways, open or closed, and the console has no errors
 * The mock's galleries have two pictures, so check 4 also adds a gallery of nine links to
 * the feed page; the viewer reads its pictures from the page's links.
 * Needs the app running against the mock Reddit (e2e/mock-reddit). Media hosts are answered
 * with public/social-share.png, so images keep their real layout offline.
 *
 * Usage: npx tsx tools/qa/picture-viewer.ts <app url> <screenshot dir>
 * Prints one line per check, then `ok` or the number of failures.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  chromium,
  devices,
  webkit,
  type Browser,
  type BrowserType,
  type Locator,
  type Page,
} from '@playwright/test'

import { signInWithoutSecure } from '@/e2e/fixtures'

const [app = 'http://localhost:3100', out = 'test-results/qa'] = process.argv.slice(2)
const origin = new URL(app).origin
const PLACEHOLDER = readFileSync(path.join(process.cwd(), 'public/social-share.png'))
/** A picture smaller than every viewport, answered for the check-1 photo to catch upscaling. */
const SMALL = { width: 300, height: 200, file: Buffer.alloc(0) as Buffer }
const PICTURE_POST = '/r/pics/comments/e2epic/picture_thread'
const PHOTO_ID = 'e2e0'
const GALLERY_ID = 'e2eh'
const GALLERY_SIZE = 9
const results: string[] = []
let failures = 0

function card(page: Page, id: string) {
  return page.locator(`article[aria-labelledby="post-title-${id}"]`)
}
function viewer(page: Page) {
  return page.locator('dialog[open]')
}
function hashOf(page: Page) {
  return page.evaluate(() => window.location.hash)
}
function settle(page: Page, ms = 600) {
  return page.waitForTimeout(ms)
}

interface Combo {
  type: BrowserType
  scheme: 'light' | 'dark'
  width: number
  touch: boolean
  label: string
  /** Sideways overflow seen at any point, and console errors. */
  overflow: string[]
  errors: string[]
  /** The address (without its query) answered with the small picture. */
  small: string | null
}

function report(label: string, pass: boolean, detail = '') {
  results.push(`${pass ? 'pass' : 'FAIL'} ${label}${detail ? `: ${detail}` : ''}`)
  if (!pass) failures++
}

/** Runs one check; a throw (a viewer that never opens, a timeout) is a failure with its message. */
async function run(combo: Combo, name: string, body: () => Promise<string | void>) {
  try {
    report(`${combo.label} ${name}`, true, (await body()) || '')
  } catch (error) {
    report(`${combo.label} ${name}`, false, String(error instanceof Error ? error.message : error))
  }
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message)
}

async function openPage(browser: Browser, combo: Combo, requested: string[]) {
  const base = combo.type === webkit ? devices['iPhone 13'] : {}
  const context = await browser.newContext({
    ...base,
    baseURL: app,
    colorScheme: combo.scheme,
    viewport: { width: combo.width, height: combo.width < 768 ? 812 : 1000 },
    hasTouch: combo.touch,
    isMobile: combo.touch,
    ignoreHTTPSErrors: true,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  await page.route(
    (url) => url.origin !== origin,
    (route) => {
      const request = route.request()
      if (request.resourceType() !== 'image') return route.abort()
      requested.push(request.url())
      const small = combo.small !== null && request.url().split('?')[0] === combo.small
      return route.fulfill({ body: small ? SMALL.file : PLACEHOLDER, contentType: 'image/png' })
    },
  )
  page.setDefaultNavigationTimeout(60_000)
  page.on('console', (message) => {
    const text = message.text()
    if (message.type() === 'error' && !text.startsWith('Failed to load resource'))
      combo.errors.push(text.slice(0, 160))
  })
  page.on('pageerror', (error) => combo.errors.push(`pageerror: ${error.message.slice(0, 160)}`))
  page.on('response', (response) => {
    if (new URL(response.url()).origin === origin && response.status() >= 400)
      combo.errors.push(`${response.status()} ${response.url()}`)
  })
  // WebKit drops the session cookies the sign-in sets over http://localhost.
  if (combo.type === webkit) await signInWithoutSecure(page, context.request, app)
  else {
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home')
  }
  await card(page, PHOTO_ID).waitFor()
  return page
}

/** Loads a page; a navigation the app's own redirect or prefetch aborts is tried once more. */
async function visit(page: Page, url: string) {
  try {
    await page.goto(url)
  } catch (error) {
    if (!String(error).includes('ERR_ABORTED')) throw error
    await page.goto(url)
  }
}

/** A tap on a touch screen, a click elsewhere. */
function press(combo: Combo, target: Locator) {
  return combo.touch ? target.tap() : target.click()
}

async function sideways(combo: Combo, page: Page, when: string) {
  const { client, scroll } = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  }))
  if (scroll > client) combo.overflow.push(`${when}: ${scroll} > ${client}`)
}

async function openViewer(combo: Combo, page: Page, link: Locator) {
  const before = page.url()
  await press(combo, link)
  await viewer(page).waitFor()
  await page.waitForFunction(() => window.location.hash === '#lightbox')
  assert(page.url() === `${before}#lightbox`, `url is ${page.url()}`)
  return viewer(page)
}

async function expectClosed(page: Page, url: string) {
  await page
    .locator('dialog[open]')
    .waitFor({ state: 'detached' })
    .catch(() => undefined)
  await page.waitForFunction((expected) => window.location.href === expected, url)
  assert((await viewer(page).count()) === 0, 'a dialog is still open')
  assert(!(await hashOf(page)), 'the URL still has a hash')
}

/** A photo link scrolled to the middle of the screen, so a tap doesn't scroll the page. */
async function linkInView(page: Page, selector = 'article a[data-picture]') {
  const index = await page.locator(selector).evaluateAll((links) => {
    const room = window.innerHeight - 260
    return links.findIndex((link, position) => {
      const { height, width } = link.getBoundingClientRect()
      return position > 0 && width > 0 && height > 0 && height < room
    })
  })
  assert(index >= 0, 'no photo link is short enough to sit fully on screen')
  const link = page.locator(selector).nth(index)
  await link.evaluate((el) => {
    const { top, height } = el.getBoundingClientRect()
    window.scrollBy(0, top + height / 2 - (window.innerHeight + 110) / 2)
  })
  await settle(page, 400)
  return link
}

async function check1(combo: Combo, page: Page) {
  await visit(page, '/home')
  await card(page, PHOTO_ID).waitFor()
  await sideways(combo, page, 'feed closed')
  const link = card(page, PHOTO_ID).locator('a[data-picture]')
  await link.scrollIntoViewIfNeeded()
  combo.small = ((await link.getAttribute('data-src')) ?? '').split('?')[0]!
  assert(combo.small.length > 0, 'the photo link has no data-src')
  await visit(page, '/home')
  await card(page, PHOTO_ID).waitFor()
  await link.scrollIntoViewIfNeeded()
  const dialog = await openViewer(combo, page, link)
  await page.waitForFunction(() => {
    const img = document.querySelector<HTMLImageElement>('dialog[open] img')
    return img?.complete && img.naturalWidth > 0
  })
  await settle(page)
  await page.screenshot({
    path: path.join(out, `viewer-${combo.type.name()}-${combo.scheme}-${combo.width}.png`),
  })
  await sideways(combo, page, 'feed open')
  const open = await page.locator('dialog[open]').count()
  const geometry = await page.evaluate(() => {
    const view = document.querySelector('dialog[open]')!
    const panel = view.getBoundingClientRect()
    const close = view.querySelector('button[aria-label="Close lightbox"]')!.getBoundingClientRect()
    const slides = [...view.querySelectorAll<HTMLImageElement>('img')]
    const center = panel.left + panel.width / 2
    const img =
      slides.find((el) => {
        const rect = el.getBoundingClientRect()
        return rect.left <= center && rect.right >= center
      }) ?? slides[0]!
    const rect = img.getBoundingClientRect()
    const declared = img.naturalWidth
    const declaredHeight = img.naturalHeight
    return {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
      panel: { l: panel.left, t: panel.top, w: panel.width, h: panel.height },
      close: { l: close.left, t: close.top, r: close.right, b: close.bottom },
      img: {
        l: rect.left,
        t: rect.top,
        r: rect.right,
        b: rect.bottom,
        w: rect.width,
        h: rect.height,
      },
      declared,
      declaredHeight,
      fit: getComputedStyle(img).objectFit,
    }
  })
  const g = geometry
  assert(open === 1, `${open} dialogs open`)
  assert(
    g.panel.l <= 1 && g.panel.t <= 1 && g.panel.w >= g.width - 1 && g.panel.h >= g.height - 1,
    `dialog ${g.panel.w}x${g.panel.h} at ${g.panel.l},${g.panel.t} in ${g.width}x${g.height}`,
  )
  assert(
    g.img.l >= -1 && g.img.t >= -1 && g.img.r <= g.width + 1 && g.img.b <= g.height + 1,
    `picture ${Math.round(g.img.w)}x${Math.round(g.img.h)} runs off the ${g.width}x${g.height} screen`,
  )
  assert(g.fit !== 'cover', `picture is object-fit ${g.fit}`)
  assert(
    g.img.w <= g.declared + 1 && g.img.h <= g.declaredHeight + 1,
    `picture ${Math.round(g.img.w)}x${Math.round(g.img.h)} is past its file's ${g.declared}x${g.declaredHeight}`,
  )
  const size = Math.min(g.close.r - g.close.l, g.close.b - g.close.t)
  assert(size >= 44, `close button is ${Math.round(size)}px`)
  assert(
    g.close.l >= 0 && g.close.t >= 0 && g.close.r <= g.width && g.close.b <= g.height,
    'close button is not fully on screen',
  )
  await dialog.getByRole('button', { name: 'Close lightbox' }).click()
  return `${Math.round(g.img.w)}x${Math.round(g.img.h)} of file ${g.declared}x${g.declaredHeight}, close ${Math.round(size)}px`
}

async function check2(combo: Combo, page: Page, how: 'button' | 'Back' | 'Escape') {
  await visit(page, '/home')
  await card(page, PHOTO_ID).waitFor()
  const link = await linkInView(page)
  const href = await link.getAttribute('href')
  const url = page.url()
  const before = await page.evaluate(() => window.scrollY)
  assert(before > 0, 'the feed is not scrolled before the viewer opens')
  const dialog = await openViewer(combo, page, link)
  if (how === 'button') await dialog.getByRole('button', { name: 'Close lightbox' }).click()
  else if (how === 'Escape') await page.keyboard.press('Escape')
  else await page.goBack()
  await expectClosed(page, url)
  await settle(page)
  const after = await page.evaluate(() => ({
    scrollY: window.scrollY,
    focus: document.activeElement?.getAttribute('href') ?? document.activeElement?.tagName,
    marked: document.activeElement?.hasAttribute('data-picture') ?? false,
  }))
  assert(Math.abs(after.scrollY - before) <= 2, `scroll ${before} -> ${after.scrollY}`)
  assert(after.marked && after.focus === href, `focus is on ${after.focus}, not the link`)
  return `scroll ${before} -> ${after.scrollY}`
}

async function check3(combo: Combo, page: Page) {
  await visit(page, '/home')
  await card(page, PHOTO_ID).waitFor()
  const link = card(page, PHOTO_ID).locator('a[data-picture]')
  await link.scrollIntoViewIfNeeded()
  const url = page.url()
  const dialog = await openViewer(combo, page, link)
  await dialog.getByRole('button', { name: 'Close lightbox' }).click()
  await expectClosed(page, url)
  await page.goForward()
  await settle(page, 1500)
  assert((await viewer(page).count()) === 0, 'Forward opened a dialog')
  assert(!(await hashOf(page)), `Forward left ${await hashOf(page)} in the URL`)
  assert(page.url() === url, `url is ${page.url()}`)
}

/** The slide in view in the open dialog, as "n of m". */
function currentSlide(page: Page) {
  return page.evaluate(() => {
    const view = document.querySelector('dialog[open]')!
    const box = view.getBoundingClientRect()
    const center = box.left + box.width / 2
    const slide = [...view.querySelectorAll('[aria-roledescription="slide"]')].find((el) => {
      const rect = el.getBoundingClientRect()
      return rect.left <= center && rect.right > center
    })
    return slide?.getAttribute('aria-label') ?? 'none'
  })
}

async function check4(combo: Combo, page: Page, requested: string[]) {
  // The feed's own gallery (two pictures): step to the second, then tap it.
  await visit(page, '/home')
  await card(page, GALLERY_ID).waitFor()
  await card(page, GALLERY_ID).scrollIntoViewIfNeeded()
  await card(page, GALLERY_ID).getByRole('button', { name: 'Next page' }).first().click()
  await settle(page)
  const second = card(page, GALLERY_ID).locator('a[data-picture]').nth(1)
  await openViewer(combo, page, second)
  await settle(page)
  const slide = await currentSlide(page)
  assert(slide === '2 of 2', `the feed gallery opened on ${slide}`)
  await page.keyboard.press('Escape')
  await expectClosed(page, page.url().replace('#lightbox', ''))

  // Nine links: tapping the second must open on it and fetch nothing 4 or more away.
  await page.evaluate((size) => {
    const group = document.createElement('div')
    group.setAttribute('data-pictures', '')
    group.setAttribute('aria-label', 'QA gallery')
    group.style.cssText = 'position:fixed;top:120px;left:0;z-index:1;display:flex;background:#fff'
    for (let n = 0; n < size; n++) {
      const link = document.createElement('a')
      link.href = `https://i.redd.it/qa-gallery-${n}.png`
      link.textContent = `${n}`
      link.style.cssText = 'display:block;width:44px;height:44px;color:#000'
      link.dataset.picture = ''
      link.dataset.src = link.href
      link.dataset.width = '800'
      link.dataset.height = '600'
      link.dataset.alt = `QA ${n}`
      group.append(link)
    }
    document.body.append(group)
  }, GALLERY_SIZE)
  requested.length = 0
  const start = 1
  await openViewer(combo, page, page.locator('[aria-label="QA gallery"] a').nth(start))
  await settle(page, 2000)
  const label = await currentSlide(page)
  assert(label === `${start + 1} of ${GALLERY_SIZE}`, `the gallery opened on ${label}`)
  const seen = requested
    .map((url) => /qa-gallery-(\d+)/.exec(url)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
  const far = seen.filter((n) => Math.abs(n - start) > 3)
  assert(seen.includes(start), 'the opened picture was never requested')
  assert(far.length === 0, `requested pictures ${far.join(', ')}, more than 3 from ${start}`)
  return `opened on ${label}, requested ${[...new Set(seen)].sort((a, b) => a - b).join(',')}`
}

async function check5(combo: Combo, page: Page) {
  await visit(page, '/home')
  await card(page, PHOTO_ID).waitFor()
  const title = card(page, PHOTO_ID).locator('h2 a')
  await page.evaluate(() => window.scrollTo(0, 120))
  await title.scrollIntoViewIfNeeded()
  await settle(page, 300)
  const feedY = await page.evaluate(() => window.scrollY)
  assert(feedY > 0, 'the feed did not scroll before the post opened')
  await press(combo, title)
  await page.waitForURL(/\/comments\/e2e0\//)
  const post = page.url()
  const link = page
    .locator(`main article[aria-labelledby="post-title-${PHOTO_ID}"] a[data-picture]`)
    .first()
  await link.waitFor()
  await sideways(combo, page, 'post closed')
  const root = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-scroll-root]')
    return el ? getComputedStyle(el).overflowY : null
  })
  if (combo.touch) assert(root !== null && /auto|scroll/.test(root), `no own scroller: ${root}`)
  const windowY = await page.evaluate(() => window.scrollY)
  await openViewer(combo, page, link)
  await settle(page, 400)
  await sideways(combo, page, 'post open')
  await page.goBack()
  await expectClosed(page, post)
  assert(
    (await page.evaluate(() => window.scrollY)) === windowY || !combo.touch,
    'the window scrolled while the viewer was open over a post',
  )
  assert(
    (await page.locator(`main article[aria-labelledby="post-title-${PHOTO_ID}"]`).count()) > 0,
    'the post is gone after the first Back',
  )
  await page.goBack()
  await page.waitForURL(/\/home$/)
  await settle(page, 1000)
  const back = await page.evaluate(() => window.scrollY)
  assert(Math.abs(back - feedY) <= 2, `feed scroll ${feedY} -> ${back}`)
  return `feed scroll ${feedY} -> ${back}${combo.touch ? `, post scroller ${root}` : ''}`
}

async function check6(combo: Combo, page: Page) {
  await visit(page, PICTURE_POST)
  const url = page.url()
  const link = page.locator('#comments a[data-picture]').first()
  await link.waitFor()
  await link.scrollIntoViewIfNeeded()
  const state = () =>
    page.evaluate(() => {
      const link = document.querySelector('#comments a[data-picture]')!
      const comment = link.closest('article')!
      const rect = comment.getBoundingClientRect()
      return {
        folded: [...document.querySelectorAll<HTMLDetailsElement>('#comments details')].map(
          (el) => el.open,
        ),
        height: Math.round(rect.height),
        visible: link.getBoundingClientRect().height > 0,
      }
    })
  const before = await state()
  await openViewer(combo, page, link)
  await sideways(combo, page, 'comment open')
  await page.keyboard.press('Escape')
  await expectClosed(page, url)
  await settle(page)
  const after = await state()
  assert(after.visible, 'the comment picture is hidden after closing')
  assert(
    JSON.stringify(before.folded) === JSON.stringify(after.folded),
    `details ${before.folded} -> ${after.folded}`,
  )
  assert(
    Math.abs(before.height - after.height) <= 1,
    `comment height ${before.height} -> ${after.height}`,
  )
  return `comment ${before.height}px before and after`
}

async function runCombo(
  browser: Browser,
  type: BrowserType,
  scheme: 'light' | 'dark',
  width: number,
) {
  const touch = width < 768
  const combo: Combo = {
    type,
    scheme,
    width,
    touch,
    label: `${type.name()} ${scheme} ${width}px`,
    overflow: [],
    errors: [],
    small: null,
  }
  const requested: string[] = []
  let page: Page
  try {
    page = await openPage(browser, combo, requested)
  } catch (error) {
    report(`${combo.label} sign in`, false, String(error).slice(0, 200))
    return
  }
  await run(combo, '1 open: covers screen, picture whole, close button', () => check1(combo, page))
  await run(combo, '2a close button: scroll and focus kept', () => check2(combo, page, 'button'))
  await run(combo, '2b Back: scroll and focus kept', () => check2(combo, page, 'Back'))
  await run(combo, '2c Escape: scroll and focus kept', () => check2(combo, page, 'Escape'))
  await run(combo, '3 button then Forward: nothing open', () => check3(combo, page))
  await run(combo, '4 gallery opens on tapped picture, far ones not requested', () =>
    check4(combo, page, requested),
  )
  await run(combo, '5 post over feed: Back closes the viewer, then the post', () =>
    check5(combo, page),
  )
  await run(combo, '6 comment picture opens, comment stays open', () => check6(combo, page))
  report(
    `${combo.label} 7 no sideways scroll`,
    combo.overflow.length === 0,
    combo.overflow.join('; '),
  )
  report(`${combo.label} 7 no console errors`, combo.errors.length === 0, combo.errors.join('; '))
  await page.context().close()
}

/** A 300x200 PNG, drawn by a plain browser page, so the script needs no image library. */
async function makeSmall() {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: SMALL.width, height: SMALL.height } })
  await page.setContent(
    `<body style="margin:0"><div style="width:${SMALL.width}px;height:${SMALL.height}px;background:linear-gradient(135deg,#ff4500,#0079d3)"></div></body>`,
  )
  SMALL.file = await page.screenshot({ scale: 'css' })
  await browser.close()
}

async function main() {
  mkdirSync(out, { recursive: true })
  await makeSmall()
  const plan: Array<[BrowserType, number]> = [
    [webkit, 375],
    [chromium, 375],
    [chromium, 768],
    [chromium, 1280],
  ]
  // One browser per size, run side by side, each doing light then dark.
  await Promise.all(
    plan.map(async ([type, width]) => {
      const browser = await type.launch()
      try {
        for (const scheme of ['light', 'dark'] as const)
          await runCombo(browser, type, scheme, width)
      } finally {
        await browser.close()
      }
    }),
  )
  results.sort()
  for (const line of results) console.log(line)
  console.log(failures ? `${failures} failed` : 'ok')
  process.exitCode = failures ? 1 : 0
}

void main()
