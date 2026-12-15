/*
 * QA for the three layouts (Full Bleed, Grouped, Compact). Needs the app running
 * against the mock Reddit (e2e/mock-reddit), as in e2e/feed-scroll.ts.
 *
 * Usage: npx tsx tools/qa/layouts.ts <mode> [app url, default http://localhost:3111] [out dir]
 *   shots    Chromium: the feed and a post page per layout, theme, and width (375, 768,
 *            1280), real size, into <out dir> (default test-results/layouts)
 *   native   WebKit, iPhone 13: touch targets, tap and touch CSS, bars, safe areas
 *   compact  Chromium: a Compact feed requests no full-size image and no video
 *   noflash  Chromium: each saved layout is on <html> before <body> parses
 *   nojs     Chromium without JavaScript: the settings form saves the layout
 *   rows     Chromium at 375 and 390px: each feed post's action row is one line, unclipped
 *   subgrid  Chromium: whether a `content-visibility: auto` list item can be a subgrid
 *   link     Chromium at 375px, Full Bleed: a link preview with a long URL stays inside
 *            the screen, ellipsized, its caption lined up with the title. The mock has no
 *            plain link post, so this puts the preview's markup into the first post.
 *   phone    Chromium at 390px and WebKit (iPhone 13), each layout: the top bar, title,
 *            and sort on /home; "More" from the header and the post nav bar; the post
 *            page's nav bar and pinned composer; Back restores the header and tab bar.
 * Prints one line per check, then `ok` or the number of failures.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import {
  chromium,
  devices,
  webkit,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test'

const [mode = 'shots', app = 'http://localhost:3111', out = 'test-results/layouts'] =
  process.argv.slice(2)
const LAYOUTS = ['full-bleed', 'grouped', 'compact'] as const
const THEMES = ['light', 'dark'] as const
// SHOT_WIDTHS=375 limits `shots` to some widths while iterating.
const WIDTHS = (process.env.SHOT_WIDTHS?.split(',').map(Number) ?? [375, 768, 1280]) as number[]
type Layout = (typeof LAYOUTS)[number]

const failures: string[] = []

function check(name: string, pass: boolean, detail = '') {
  console.log(`${pass ? 'pass' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!pass) failures.push(name)
}

/** A stand-in for Reddit media: a gradient sized like the request asks, so shots look real. */
function placeholder(url: string): string {
  const hue = [...url].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
  // No size or viewBox: the image has no ratio of its own, so it fills whatever box the post gives it.
  return `<svg xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="hsl(${hue} 70% 55%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 70% 35%)"/>
    </linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`
}

async function context(
  browser: Browser,
  options: { layout?: Layout; theme?: 'light' | 'dark'; width?: number; javaScript?: boolean },
): Promise<BrowserContext> {
  const width = options.width ?? 390
  const ctx = await browser.newContext({
    baseURL: app,
    colorScheme: options.theme ?? 'light',
    viewport: { width, height: width < 768 ? 812 : 1000 },
    javaScriptEnabled: options.javaScript ?? true,
  })
  if (options.layout) {
    await ctx.addCookies([{ name: 'rv_layout', value: options.layout, url: app }])
  }
  return ctx
}

/** Signs in through the mock OAuth flow. Media hosts get a placeholder, never the network. */
async function signIn(page: Page, onMedia?: (url: string) => void) {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
    const url = route.request().url()
    onMedia?.(url)
    return route.fulfill({ body: placeholder(url), contentType: 'image/svg+xml' })
  })
  await page.addInitScript('globalThis.__name = (fn) => fn')
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home')
  await page.locator('main article h2 a').first().waitFor()
}

/** The dev server's corner badge isn't part of the app. */
async function hideDevIndicator(page: Page) {
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important }' })
}

/** A post with comments: the first feed post whose title links to a comments page. */
async function postPath(page: Page): Promise<string> {
  const href = await page.locator('main article h2 a').first().getAttribute('href')
  if (!href) throw new Error('No post link in the feed')
  return href
}

async function shots() {
  mkdirSync(out, { recursive: true })
  const browser = await chromium.launch()
  const saved: string[] = []
  for (const layout of LAYOUTS) {
    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        const ctx = await context(browser, { layout, theme, width })
        const page = await ctx.newPage()
        await signIn(page)
        await page.waitForTimeout(400)
        await hideDevIndicator(page)
        const feed = path.join(out, `${layout}-${theme}-${width}-feed.png`)
        await page.screenshot({ path: feed })
        const post = await postPath(page)
        await page.goto(post)
        await page.locator('main h1').first().waitFor()
        await page.waitForTimeout(400)
        await hideDevIndicator(page)
        const detail = path.join(out, `${layout}-${theme}-${width}-post.png`)
        await page.screenshot({ path: detail })
        saved.push(feed, detail)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        check(`${layout} ${theme} ${width} post page fits without sideways scroll`, overflow <= 0)
        await ctx.close()
      }
    }
  }
  await browser.close()
  console.log(`saved ${saved.length} screenshots to ${out}`)
}

/**
 * Every control a finger can hit: buttons, summaries, and links styled as controls.
 * Links in running text (meta lines, titles, Reddit HTML) are exempt, as WCAG 2.5.8 allows.
 */
const CONTROLS = 'button:not([disabled]), summary, [role="button"], a[class]'
const TEXT = 'p, h1, h2, h3, [class*="reddit-html"], [class*="linkLine"]'

async function native() {
  const browser = await webkit.launch()
  for (const layout of LAYOUTS) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], baseURL: app })
    await ctx.addCookies([{ name: 'rv_layout', value: layout, url: app }])
    const page = await ctx.newPage()
    await signIn(page)
    const report = await page.evaluate(
      ([selector, text]) => {
        const visible = (el: Element) => {
          const box = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          return box.width > 0 && box.height > 0 && style.visibility !== 'hidden'
        }
        const controls = [...document.querySelectorAll(selector)].filter(
          (el) =>
            visible(el) &&
            !el.closest('[aria-hidden="true"]') &&
            !el.closest('.visually-hidden') &&
            !el.closest(text),
        )
        const small = controls
          .map((el) => {
            const box = el.getBoundingClientRect()
            return { el, w: Math.round(box.width), h: Math.round(box.height) }
          })
          .filter(({ w, h }) => w < 44 || h < 44)
          .map(
            ({ el, w, h }) =>
              `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 20)}" ${w}x${h}`,
          )
        const touch = controls
          .filter((el) => {
            const style = getComputedStyle(el)
            return (
              style.touchAction !== 'manipulation' ||
              !/rgba\(0, 0, 0, 0\)|transparent/.test(
                style.getPropertyValue('-webkit-tap-highlight-color'),
              )
            )
          })
          .map(
            (el) =>
              `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${getComputedStyle(el).touchAction}`,
          )
        const header = document.querySelector('header')
        const bar = document.querySelector('nav[aria-label="Sections"]')
        const style = (el: Element | null) => (el ? getComputedStyle(el) : null)
        const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content')
        return {
          count: controls.length,
          small,
          touch,
          headerSelect: style(header)?.userSelect ?? style(header)?.webkitUserSelect,
          headerBlur:
            style(header)?.backdropFilter ||
            style(header)?.getPropertyValue('-webkit-backdrop-filter'),
          barDisplay: style(bar)?.display,
          barSelect: style(bar)?.userSelect ?? style(bar)?.webkitUserSelect,
          barBlur:
            style(bar)?.backdropFilter || style(bar)?.getPropertyValue('-webkit-backdrop-filter'),
          bodySelect: style(document.querySelector('main article h2'))?.userSelect,
          viewport,
        }
      },
      [CONTROLS, TEXT] as const,
    )
    check(
      `${layout}: ${report.count} controls are at least 44x44`,
      report.small.length === 0,
      report.small.slice(0, 8).join('; '),
    )
    check(
      `${layout}: controls have no tap highlight and no double-tap zoom wait`,
      report.touch.length === 0,
      report.touch.slice(0, 5).join('; '),
    )
    check(
      `${layout}: header text isn't selectable`,
      report.headerSelect === 'none',
      String(report.headerSelect),
    )
    // Compact's orangered header is solid, so nothing blurs behind it.
    check(
      `${layout}: header is ${layout === 'compact' ? 'solid, unblurred' : 'translucent material'}`,
      layout === 'compact' ? report.headerBlur === 'none' : /blur/.test(String(report.headerBlur)),
      String(report.headerBlur),
    )
    check(
      `${layout}: post titles stay selectable`,
      report.bodySelect !== 'none',
      String(report.bodySelect),
    )
    check(
      `${layout}: viewport covers the safe areas`,
      /viewport-fit=cover/.test(String(report.viewport)),
      String(report.viewport),
    )
    if (layout === 'compact') {
      check('compact: no tab bar', report.barDisplay === 'none', String(report.barDisplay))
    } else {
      check(`${layout}: tab bar shows`, report.barDisplay === 'flex', String(report.barDisplay))
      check(
        `${layout}: tab bar text isn't selectable`,
        report.barSelect === 'none',
        String(report.barSelect),
      )
      check(
        `${layout}: tab bar is translucent material`,
        /blur/.test(String(report.barBlur)),
        String(report.barBlur),
      )
      const current = await page
        .locator('nav[aria-label="Sections"] [aria-current="page"]')
        .textContent()
      check(`${layout}: tab bar marks Home`, current?.trim() === 'Home', String(current))
      await page.evaluate(() => scrollTo(0, 1500))
      await page.waitForTimeout(300)
      // A DOM click: the dev server's indicator covers the bottom-left corner.
      await page
        .locator('nav[aria-label="Sections"] [aria-current="page"]')
        .evaluate((el: HTMLElement) => el.click())
      await page.waitForFunction(() => scrollY === 0, null, { timeout: 3000 }).catch(() => {})
      check(
        `${layout}: tapping the current tab scrolls to the top`,
        (await page.evaluate(() => scrollY)) === 0,
      )
    }
    mkdirSync(out, { recursive: true })
    await page.evaluate(() => scrollTo(0, 600))
    await page.waitForTimeout(300)
    await page.screenshot({ path: path.join(out, `${layout}-webkit-bars.png`) })
    await ctx.close()
  }
  await browser.close()
}

async function compact() {
  const browser = await chromium.launch()
  const ctx = await context(browser, { layout: 'compact', width: 390 })
  const page = await ctx.newPage()
  const media: string[] = []
  await signIn(page, (url) => media.push(url))
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 1500)
    await page.waitForTimeout(150)
  }
  const report = await page.evaluate(() => ({
    videos: document.querySelectorAll('main video, main iframe').length,
    // Flair emoji in the meta line are 16px icons, not post media.
    images: [...document.querySelectorAll<HTMLImageElement>('main article img')]
      .filter((img) => !img.closest('p'))
      .map((img) => ({
        sizes: img.getAttribute('sizes'),
        width: Math.round(img.getBoundingClientRect().width),
      })),
    rows: document.querySelectorAll('main article').length,
  }))
  const video = media.filter((url) => /v\.redd\.it|\.mp4|\.m3u8|youtube|vimeo/.test(url))
  // Reddit's full-size images are i.redd.it or the unscaled preview; thumbnails ask for a
  // width. The header avatar is a snoovatar.
  const full = media.filter(
    (url) =>
      (/i\.redd\.it|i\.imgur\.com/.test(url) && !url.includes('/snoovatar/')) ||
      (/preview\.redd\.it/.test(url) && !/width=\d+/.test(url)),
  )
  check(`compact: ${report.rows} rows render`, report.rows > 10)
  check(
    'compact: no video or embed elements in the feed',
    report.videos === 0,
    String(report.videos),
  )
  check('compact: no video requests', video.length === 0, video.slice(0, 3).join(' '))
  check('compact: no full-size image requests', full.length === 0, full.slice(0, 3).join(' '))
  const big = report.images.filter((img) => img.width > 72 || img.sizes !== '72px')
  check(
    `compact: all ${report.images.length} feed images are 72px thumbnails`,
    big.length === 0,
    JSON.stringify(big.slice(0, 3)),
  )
  console.log(`  ${media.length} media requests in all`)
  await browser.close()
}

async function noflash() {
  const browser = await chromium.launch()
  for (const layout of LAYOUTS) {
    const ctx = await context(browser, { layout })
    const page = await ctx.newPage()
    await signIn(page)
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        if (document.body) {
          ;(window as unknown as { firstLayout: string }).firstLayout =
            document.documentElement.dataset.layout ?? ''
          observer.disconnect()
        }
      }).observe(document, { childList: true, subtree: true })
    })
    await page.reload()
    const first = await page.evaluate(
      () => (window as unknown as { firstLayout: string }).firstLayout,
    )
    check(`${layout} is on <html> before the body parses`, first === layout, first)
    await ctx.close()
  }
  await browser.close()
}

async function nojs() {
  const browser = await chromium.launch()
  // Sign in with JavaScript, then reuse the session without it.
  const signedIn = await context(browser, {})
  const first = await signedIn.newPage()
  await signIn(first)
  const state = await signedIn.storageState()
  await signedIn.close()
  const ctx = await browser.newContext({
    baseURL: app,
    storageState: state,
    javaScriptEnabled: false,
  })
  const page = await ctx.newPage()
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Compact' }).click()
  await page.waitForLoadState('load')
  const cookie = (await ctx.cookies()).find((c) => c.name === 'rv_layout')?.value
  check('no JS: Compact saves to the cookie', cookie === 'compact', String(cookie))
  await page.goto('/settings')
  const pressed = await page.getByRole('button', { name: 'Compact' }).getAttribute('aria-pressed')
  check('no JS: settings shows Compact after a reload', pressed === 'true', String(pressed))
  await page.goto('/home')
  // Without JavaScript the streamed feed stays where React wrote it, after <main>.
  const rows = (await page.content()).match(/<article [^>]*class="[^"]*compact/g)?.length ?? 0
  check('no JS: the feed renders Compact rows', rows > 0, String(rows))
  await ctx.close()
  await browser.close()
}

async function rows() {
  const browser = await chromium.launch()
  for (const layout of LAYOUTS) {
    for (const width of [375, 390]) {
      const ctx = await context(browser, { layout, width })
      const page = await ctx.newPage()
      await signIn(page)
      const report = await page.evaluate(async () => {
        // Reddit Sans is wider than the fallback font, and islands change once they
        // hydrate: measure after both.
        await document.fonts.ready
        await new Promise((resolve) => setTimeout(resolve, 1500))
        const posts = [...document.querySelectorAll('main article')].slice(0, 20)
        let wrapped = 0
        let clipped = 0
        for (const post of posts) {
          const share = post.querySelector('a[title="Open on Reddit"]')!.getBoundingClientRect()
          const up = post.querySelector('button[aria-label^="Upvote"]')!.getBoundingClientRect()
          if (Math.abs(share.top - up.top) > 4) wrapped++
          if (share.right > innerWidth) clipped++
        }
        const first = posts[0]!.querySelector('[class*="actions"]')!
        const widths = [...first.children].map((el) => Math.round(el.getBoundingClientRect().width))
        return {
          posts: posts.length,
          wrapped,
          clipped,
          widths,
          row: Math.round(first.getBoundingClientRect().width),
        }
      })
      for (const route of ['/home', '/saved', '/r/pics']) {
        await page.goto(route)
        await page.locator('main article').first().waitFor()
        await page.evaluate(() => document.fonts.ready)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        check(
          `${layout} ${width}: ${route} fits without sideways scroll`,
          overflow <= 0,
          `${overflow}px`,
        )
      }
      check(
        `${layout} ${width}: ${report.posts} action rows on one line, none clipped`,
        report.wrapped === 0 && report.clipped === 0,
        `${report.wrapped} wrapped, ${report.clipped} clipped; first row ${report.row}px holds ${report.widths.join('+')}`,
      )
      await ctx.close()
    }
  }
  await browser.close()
}

/** Builds a small list with and without `content-visibility: auto` on the items. */
async function subgrid() {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const columns = async (visibility: string) => {
    await page.setContent(`<style>
      ol { display: grid; grid-template-columns: [a] auto [b] auto [c] 1fr; padding: 0; width: 400px }
      li { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; content-visibility: ${visibility} }
      span { border: 1px solid }
    </style><ol>
      <li><span>1</span><span>22</span><span>x</span></li>
      <li><span>333333</span><span>4</span><span>x</span></li>
    </ol>`)
    return page.evaluate(() =>
      [...document.querySelectorAll('li')].map((li) => {
        const [first, second] = [...li.children].map((cell) => cell.getBoundingClientRect())
        return {
          left: Math.round(second!.left),
          sameRow: Math.round(first!.top) === Math.round(second!.top),
        }
      }),
    )
  }
  const aligned = (rows: Array<{ left: number; sameRow: boolean }>) =>
    rows.every((row) => row.sameRow) && rows[0]!.left === rows[1]!.left
  const plain = await columns('visible')
  const skipped = await columns('auto')
  check(
    'subgrid lines up columns across rows without content-visibility',
    aligned(plain),
    JSON.stringify(plain),
  )
  console.log(
    `info with content-visibility: auto the item ${aligned(skipped) ? 'is' : 'is not'} a subgrid: ${JSON.stringify(skipped)}`,
  )
  await browser.close()
}

async function link() {
  mkdirSync(out, { recursive: true })
  const browser = await chromium.launch()
  for (const theme of THEMES) {
    const ctx = await context(browser, { layout: 'full-bleed', theme, width: 375 })
    const page = await ctx.newPage()
    await signIn(page)
    await hideDevIndicator(page)
    // Let hydration and the entry fade finish first; a re-render would drop the markup.
    await page.waitForTimeout(1500)
    const report = await page.evaluate(() => {
      const names = new Set<string>()
      const walk = (rules: CSSRuleList) => {
        for (const rule of rules) {
          if ('selectorText' in rule) {
            for (const [, full] of (rule as CSSStyleRule).selectorText.matchAll(
              /\.([\w-]*-module__[\w-]*__[A-Za-z][A-Za-z0-9]*)\b/g,
            )) {
              if (full) names.add(full)
            }
          }
          if ('cssRules' in rule) walk((rule as CSSGroupingRule).cssRules)
        }
      }
      for (const sheet of document.styleSheets) walk(sheet.cssRules)
      // Dev builds name a module class `<file>-module__<hash>__<name>`.
      const cls = (local: string, file = 'media') =>
        [...names].find((n) => n.startsWith(`${file}-module__`) && n.endsWith(`__${local}`)) ??
        `missing-${local}`
      const icon = `<svg aria-hidden="true" class="${cls('icon', 'icon')}" viewBox="0 0 20 20"><path d="M4 10h12"/></svg>`
      const url = `https://www.example-news-site.com/2026/12/14/a-very-long-article-slug-that-runs-well-past-the-width-of-any-phone-screen?utm_source=reddit`
      const article = document.querySelector('main article')!
      const body = [...article.querySelectorAll('*')].find((el) =>
        [...el.classList].some((c) => c.endsWith('__body')),
      )!
      // Swap the post's own media (everything after its title) for the preview.
      const kids = [...body.children]
      const titleAt = kids.findIndex((el) => el.querySelector('h2') || el.matches('h2'))
      for (const child of kids.slice(titleAt + 1)) child.remove()
      body.insertAdjacentHTML(
        'beforeend',
        `<a class="${cls('linkCard')} ${cls('linkPreview')}" href="${url}">
          <img alt="" class="${cls('linkImage')}" height="628" src="https://i.redd.it/link.jpg" width="1200">
          <span class="${cls('linkCaption')}">${icon}<span class="${cls('linkText')}">
            <span class="${cls('linkDomain')}">example-news-site.com</span>
            <span class="${cls('linkUrl')}">${url}</span></span>${icon}</span></a>`,
      )
      const card = body.lastElementChild!.getBoundingClientRect()
      const caption = body.querySelector('[class$="__linkCaption"]')!
      const icons = caption.querySelectorAll('svg')
      const urlEl = caption.querySelector('[class$="__linkUrl"]') as HTMLElement
      const title = article.querySelector('h2')!.getBoundingClientRect()
      return {
        missing: [...body.lastElementChild!.outerHTML.matchAll(/missing-\w+/g)].map((m) => m[0]),
        cardRight: card.right,
        viewport: document.documentElement.clientWidth,
        iconRight: icons[1]!.getBoundingClientRect().right,
        ellipsized: urlEl.scrollWidth > urlEl.clientWidth,
        captionInset: icons[0]!.getBoundingClientRect().left,
        titleLeft: title.left,
      }
    })
    check(
      `${theme} preview uses real class names`,
      report.missing.length === 0,
      report.missing.join(),
    )
    check(
      `${theme} preview fits the screen`,
      report.cardRight <= report.viewport + 0.5,
      `${report.cardRight} of ${report.viewport}`,
    )
    check(
      `${theme} external icon in view`,
      report.iconRight <= report.cardRight,
      `${report.iconRight} of ${report.cardRight}`,
    )
    check(`${theme} long URL ellipsized`, report.ellipsized)
    check(
      `${theme} caption lines up with the title`,
      Math.abs(report.captionInset - report.titleLeft) <= 1,
      `icon ${report.captionInset}, title ${report.titleLeft}`,
    )
    await page.screenshot({ path: path.join(out, `link-${theme}-375.png`) })
    await ctx.close()
  }
  await browser.close()
}

async function phone() {
  for (const [engine, launch] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ] as const) {
    const browser = await launch.launch()
    for (const layout of LAYOUTS) {
      const ctx =
        engine === 'webkit'
          ? await browser.newContext({ ...devices['iPhone 13'], baseURL: app })
          : await context(browser, { layout })
      if (engine === 'webkit') {
        await ctx.addCookies([{ name: 'rv_layout', value: layout, url: app }])
      }
      const page = await ctx.newPage()
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await signIn(page)
      await hideDevIndicator(page)
      const name = `${engine} ${layout}`
      const header = page.locator('header').first()
      const tabBar = page.getByRole('navigation', { name: 'Sections' })
      const menu = page.locator('#more-menu')

      const feed = await page.evaluate(() => {
        const shown = (el: Element | null) =>
          !!el && el.getBoundingClientRect().width > 1 && getComputedStyle(el).display !== 'none'
        const main = document.querySelector('main')!
        return {
          switcher: shown(document.querySelector('[data-feed-switcher] button')),
          searchField: shown(document.querySelector('header input[type="search"]')),
          gear: shown(document.querySelector('header [aria-label="Settings"]')),
          title: shown(main.querySelector('h1')),
          sortRow: shown(main.querySelector('[data-switcher-feed]')),
          rising: shown(main.querySelector('[data-switcher-feed] [data-sort="rising"]')),
          clock: shown(main.querySelector('[data-switcher-feed] [aria-label^="Time range"]')),
        }
      })
      const want = {
        switcher: true,
        searchField: false,
        gear: false,
        title: layout === 'grouped',
        sortRow: layout === 'compact',
        rising: false,
        clock: layout === 'compact',
      }
      check(
        `${name}: /home top bar, title, and sort`,
        JSON.stringify(feed) === JSON.stringify(want),
        JSON.stringify(feed),
      )

      await header.getByRole('button', { name: 'More' }).click()
      check(
        `${name}: "More" from the header`,
        await menu.getByRole('button', { name: 'Sign out' }).isVisible(),
      )
      await page.keyboard.press('Escape')

      await page.locator('[data-feed-switcher] button').click()
      await page.locator('#feed-switcher').getByRole('link', { name: 'New', exact: true }).click()
      const tapped = await page
        .waitForURL(/\/home\?sort=new$/, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
      check(`${name}: tapping "New" in the feed switcher opens /home?sort=new`, tapped, page.url())
      await page.goto('/home')

      await page.locator('main article h2 a').first().click()
      await page.waitForURL(/\/comments\//)
      await page.locator('[data-post-nav]').waitFor()
      await page
        .locator('#comments-heading')
        .evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await page.waitForTimeout(300)
      const post = await page.evaluate(() => {
        const nav = document.querySelector('[data-post-nav]')!.getBoundingClientRect()
        const composer = document.querySelector('[class*="thread-module"][class*="composer"]')
        const box = composer?.getBoundingClientRect()
        return {
          navTop: Math.round(nav.top),
          navHeight: Math.round(nav.height),
          composerBottom: box ? Math.round(window.innerHeight - box.bottom) : null,
          composerHeight: box ? Math.round(box.height) : null,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      })
      check(
        `${name}: post header and tab bar hidden`,
        !(await header.isVisible()) && !(await tabBar.isVisible()),
      )
      check(
        `${name}: post nav bar sticks at the top, 44px`,
        post.navTop === 0 && post.navHeight >= 44 && post.navHeight <= 48,
        JSON.stringify(post),
      )
      check(
        `${name}: composer pinned to the bottom, one line`,
        post.composerBottom === 0 && (post.composerHeight ?? 99) <= 70,
        JSON.stringify(post),
      )
      check(`${name}: post page doesn't scroll sideways`, post.overflow <= 0, String(post.overflow))
      await page.locator('[data-post-nav]').getByRole('button', { name: 'More' }).click()
      check(
        `${name}: "More" from the post nav bar`,
        await menu.getByRole('link', { name: 'Saved' }).isVisible(),
      )
      await page.keyboard.press('Escape')

      await page.goBack()
      await page.waitForURL(/\/home$/)
      const restored = await (async () => {
        const deadline = Date.now() + 3000
        for (;;) {
          const ok =
            (await header.isVisible()) && (layout === 'compact' || (await tabBar.isVisible()))
          if (ok || Date.now() > deadline) return ok
          await page.waitForTimeout(100)
        }
      })()
      check(
        `${name}: Back restores the header and tab bar`,
        restored,
        `header=${await header.isVisible()} tabBar=${await tabBar.isVisible()}`,
      )
      check(`${name}: no page errors`, errors.length === 0, errors.join(' | '))
      await ctx.close()
    }
    await browser.close()
  }
}

const MODES: Record<string, () => Promise<void>> = {
  phone,
  shots,
  native,
  compact,
  noflash,
  nojs,
  rows,
  subgrid,
  link,
}
const run = MODES[mode]
if (!run) {
  console.log(`Unknown mode ${mode}. Modes: ${Object.keys(MODES).join(', ')}`)
  process.exit(2)
}
await run()
console.log(failures.length === 0 ? 'ok' : `${failures.length} failed`)
process.exit(failures.length === 0 ? 0 : 1)
