/*
 * QA for the card grids on the signed-out pages (/, /donate, /about) at 375, 768,
 * and 1280px. Checks that each card's children share a top with the cards beside
 * it, also after lengthening one title per grid, and that no console error or
 * failed request appears. Saves card boxes to <out>/<label>.json and, with
 * --shots, full-page screenshots in light and dark, so two runs can be compared.
 *
 * Usage: npx tsx tools/qa/public-cards.ts <app url> <out dir> <label> [--shots]
 * Prints one line per misaligned grid or error, then `ok` or the number of failures.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Page } from '@playwright/test'

const [app = 'https://localhost:3000', out = 'test-results/qa', label = 'run'] = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--'))
const shots = process.argv.includes('--shots')
const PAGES = ['/', '/donate', '/about']
const WIDTHS = [375, 768, 1280]

interface Grid {
  title: string
  misaligned: boolean
  cards: Array<{ top: number; left: number; width: number; height: number; kids: number[] }>
}

/** Every grid of cards on the page, with each card's box and its children's offsets. */
function measure(page: Page): Promise<Grid[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('main section')].flatMap((section) => {
      const grid = section.querySelector(':scope > :is(ul, ol, div):has(h3)')
      if (!grid || getComputedStyle(grid).display !== 'grid') return []
      const cards = [...grid.children].map((card) => {
        const box = card.getBoundingClientRect()
        return {
          top: Math.round(box.top + scrollY),
          left: Math.round(box.left),
          width: Math.round(box.width),
          height: Math.round(box.height),
          kids: [...card.children].map((kid) =>
            Math.round(kid.getBoundingClientRect().top - box.top),
          ),
        }
      })
      const rows = new Map<number, number[][]>()
      for (const card of cards) rows.set(card.top, [...(rows.get(card.top) ?? []), card.kids])
      const misaligned = [...rows.values()].some((row) => {
        const shared = Math.min(...row.map((kids) => kids.length))
        return Array.from({ length: shared }).some(
          (_, i) => new Set(row.map((kids) => kids[i])).size > 1,
        )
      })
      return [{ title: section.querySelector('h2')?.textContent ?? '', misaligned, cards }]
    }),
  )
}

const failures: string[] = []
const results: Record<string, Grid[]> = {}
const browser = await chromium.launch()

for (const scheme of shots ? (['light', 'dark'] as const) : (['light'] as const)) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, colorScheme: scheme })
  const page = await context.newPage()
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(`console: ${message.text()}`)
  })
  page.on('response', (response) => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`)
  })
  page.on('requestfailed', (request) => failures.push(`failed: ${request.url()}`))

  for (const route of PAGES) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(app + route, { waitUntil: 'networkidle' })
      const key = `${route} ${width}`

      if (scheme === 'light') {
        results[key] = await measure(page)
        if (results[key].length === 0) failures.push(`${key}: no card grids found`)
        await page.evaluate(() => {
          // The first card's title in each grid.
          for (const section of document.querySelectorAll('main section')) {
            const title = section.querySelector(':scope > :is(ul, ol, div) h3')
            if (title) title.textContent += ' with a title far longer than the cards beside it'
          }
        })
        const long = await measure(page)
        for (const grid of [
          ...results[key],
          ...long.map((g) => ({ ...g, title: `${g.title} (long title)` })),
        ]) {
          if (grid.misaligned) failures.push(`${key}: ${grid.title} is misaligned`)
        }
        await page.goto(app + route, { waitUntil: 'networkidle' })
      }

      if (shots) {
        const dir = path.join(out, label)
        mkdirSync(dir, { recursive: true })
        const name = route === '/' ? 'home' : route.slice(1)
        await page.screenshot({
          path: path.join(dir, `${name}-${width}-${scheme}.png`),
          fullPage: true,
        })
      }
    }
  }
  await context.close()
}

await browser.close()
mkdirSync(out, { recursive: true })
writeFileSync(path.join(out, `${label}.json`), JSON.stringify(results, null, 1))
for (const failure of failures) console.log(failure)
console.log(failures.length ? `${failures.length} failures` : 'ok')
process.exitCode = failures.length ? 1 : 0
