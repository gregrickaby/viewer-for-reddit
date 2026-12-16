/*
 * Screenshots of stories from the running Storybook: 390 and 1280 wide, light and dark,
 * clipped to the story's content plus a margin, at device scale 2 for the phone. Waits for
 * images, fonts and the story's play function.
 *
 *   npm run story:shots -- components-gallery--captions components-gallery--middle-of-many [--out dir] [--port 6007]
 *
 * The port is 6006, or `STORYBOOK_PORT`, or `--port`. The default output folder is
 * `.plans/look/` in this checkout. Prints the files written.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Page } from '@playwright/test'

import {
  clipFor,
  iframeUrl,
  parseStoryShots,
  shotsFor,
  storyFailure,
  storybookUrl,
  suggestIds,
  type StoryEvent,
  type StoryShotsArgs,
} from '@/tools/lib/cli'
import { repoRoot } from '@/tools/lib/steps'

function fail(message: string): never {
  console.log(message)
  process.exit(1)
}

let args: StoryShotsArgs
try {
  args = parseStoryShots(process.argv.slice(2), process.env)
} catch (error) {
  fail((error as Error).message)
}

const base = storybookUrl(args.port)
let known: string[]
try {
  const response = await fetch(`${base}/index.json`, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) {
    const body = (await response.text()).trim().split('\n')[0]?.slice(0, 200)
    fail(
      `Storybook answered ${response.status} ${response.statusText} for ${base}/index.json: ${body}`,
    )
  }
  const index = (await response.json()) as { entries: Record<string, { id: string; type: string }> }
  known = Object.values(index.entries)
    .filter((entry) => entry.type === 'story')
    .map((entry) => entry.id)
} catch {
  fail(`Storybook is not running at ${base}. Start it with \`npm run storybook\`, or pass --port.`)
}

const missing = args.ids.filter((id) => !known.includes(id))
if (missing.length) {
  fail(
    missing
      .map((id) => {
        const near = suggestIds(id, known)
        return `No story with the id "${id}".${near.length ? ` Similar:\n${near.join('\n')}` : ''}`
      })
      .join('\n'),
  )
}

const outDir = path.resolve(args.out ?? path.join(repoRoot, '.plans/look'))
mkdirSync(outDir, { recursive: true })

const WAIT_MS = 15000
const EVENTS = [
  'storyFinished',
  'playFunctionThrewException',
  'storyThrewException',
  'storyErrored',
]

/** Records the channel's story events from before the story renders. */
function listenScript(events: string[]) {
  return `
  (() => {
    const names = ${JSON.stringify(events)}
    window.__storyEvents = []
    let channel
    Object.defineProperty(window, '__STORYBOOK_ADDONS_CHANNEL__', {
      configurable: true,
      get: () => channel,
      set: (value) => {
        channel = value
        for (const name of names) {
          value.on(name, (payload) => {
            // The full payload carries every accessibility rule's result.
            const violations = (payload.reporters || []).flatMap((reporter) =>
              ((reporter.result && reporter.result.violations) || []).map((rule) => rule.id),
            )
            window.__storyEvents.push({
              name,
              payload: { status: payload.status, message: payload.message, violations },
            })
          })
        }
      },
    })
  })()
`
}

/** Waits until the play function has run, then for fonts and every image to load. */
async function settle(page: Page, id: string) {
  const timeout = (what: string) =>
    new Error(`${id}: ${what} did not finish within ${WAIT_MS / 1000}s`)
  await page
    .waitForFunction(
      () => {
        const preview = (
          window as unknown as { __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } } }
        ).__STORYBOOK_PREVIEW__
        return ['finished', 'errored', 'aborted'].includes(preview?.currentRender?.phase ?? '')
      },
      undefined,
      { timeout: WAIT_MS },
    )
    .catch(() => {
      throw timeout('the play function')
    })
  const stuck = await page.evaluate(async (ms) => {
    // Lazy pictures outside the screen never load by themselves.
    for (const image of document.images) image.loading = 'eager'
    const pending = [...document.images].filter((image) => !image.complete)
    // Listen before waiting for fonts, so a picture that loads meanwhile is not missed.
    const loaded = Promise.all(
      pending.map((image) => new Promise((done) => (image.onload = image.onerror = done))),
    )
    try {
      await Promise.race([document.fonts.ready, new Promise((_, reject) => setTimeout(reject, ms))])
      await Promise.race([loaded, new Promise((_, reject) => setTimeout(reject, ms))])
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      return undefined
    } catch {
      return [...document.images]
        .filter((image) => !image.complete)
        .map((image) => image.currentSrc || image.src)
    }
  }, WAIT_MS)
  if (stuck) throw timeout(stuck.length ? `pictures (${stuck.slice(0, 3).join(', ')})` : 'fonts')
}

const written: string[] = []
const failures: string[] = []
const browser = await chromium.launch()
try {
  for (const id of args.ids) {
    for (const shot of shotsFor(id)) {
      const context = await browser.newContext({
        viewport: { width: shot.width, height: 900 },
        deviceScaleFactor: shot.scale,
        hasTouch: shot.device === 'phone',
        isMobile: shot.device === 'phone',
      })
      const page = await context.newPage()
      await page.addInitScript(listenScript(EVENTS))
      try {
        await page.goto(iframeUrl(args.port, id, shot.theme))
        await settle(page, id)
        const box = await page.evaluate(() => {
          const root = document.querySelector('#storybook-root') as HTMLElement
          const rects = [...root.children].map((child) => child.getBoundingClientRect())
          const left = Math.min(...rects.map((r) => r.left))
          const top = Math.min(...rects.map((r) => r.top))
          const right = Math.max(...rects.map((r) => r.right))
          const bottom = Math.max(...rects.map((r) => r.bottom))
          return {
            x: left + window.scrollX,
            y: top + window.scrollY,
            width: right - left,
            height: bottom - top,
            pageWidth: document.documentElement.scrollWidth,
            pageHeight: document.documentElement.scrollHeight,
          }
        })
        const events = await page.evaluate(
          () => (window as unknown as { __storyEvents: StoryEvent[] }).__storyEvents,
        )
        const failure = storyFailure(events)
        const file = path.join(
          outDir,
          failure ? shot.file.replace('.png', '--FAILED.png') : shot.file,
        )
        if (failure) failures.push(`FAILED: ${id} (${shot.device}, ${shot.theme}): ${failure}`)
        await page.screenshot({
          path: file,
          fullPage: true,
          clip: clipFor(box, { width: box.pageWidth, height: box.pageHeight }),
        })
        written.push(file)
      } finally {
        await context.close()
      }
    }
  }
} catch (error) {
  fail(`Screenshot failed: ${(error as Error).message.split('\n')[0]}`)
} finally {
  await browser.close()
}
console.log(written.join('\n'))
if (failures.length) {
  console.log(failures.join('\n'))
  process.exit(1)
}
