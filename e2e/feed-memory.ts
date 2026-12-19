/**
 * Memory of the page in WebKit while a deep feed opens a post, the moment two Mobile
 * Safari pages died on 2026-12-14 and 12-15. macOS only: it reads the WebKit
 * content process's footprint with `footprint`, the measure iOS kills a page by.
 *
 * Start both first, as for `e2e/feed-scroll.ts`:
 *   MOCK_FEED_COPIES=3 npx tsx e2e/mock-reddit/server.ts
 *   BASE_URL=http://localhost:3100 REDDIT_API_BASE=http://localhost:4010 \
 *     REDDIT_WWW_BASE=http://localhost:4010 ... npx next dev -p 3100
 *
 * Usage:
 *   npx tsx e2e/feed-memory.ts [--posts=75] [--runs=2] [--dpr=3] [--variants=asis,noimages,noplayers] [--tap=post|sub]
 *
 * Every image is a 1080x1350 JPEG and every video a 720x1280 MP4, made once with
 * `magick` and `ffmpeg`, so decoding costs what a phone photo or clip would. Each run
 * emulates a phone with touch, scrolls a screen at a time until the feed holds `--posts` posts, then taps the post
 * nearest the top of the screen (`--tap=sub` taps that post's subreddit link instead) and samples the footprint every 100ms for 4 seconds,
 * then goes back to the feed and samples again.
 * Variants change the feed just before the tap: `noimages` points every image at a
 * 1x1 GIF, `noplayers` unloads every video, `novt` turns off view transitions. `backlink` goes /settings to /home by its breadcrumb. `sort` taps the Top
 * sort link instead of a post, which crossfades the feed (`ContentReveal`). Prints one line per run, then `ok`.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit, type Page } from '@playwright/test'

import { POSTS } from './flick'

const APP_URL = process.env.APP_URL ?? 'http://localhost:3100'
const OFFSITE = /^https?:\/\/(?!localhost[:/])/

const args = process.argv.slice(2)
const option = (name: string, fallback: string) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback
const TARGET = Number(option('posts', '75'))
const RUNS = Number(option('runs', '2'))
const DPR = Number(option('dpr', '3'))
const TAP = option('tap', 'post')
const VARIANTS = option('variants', 'asis,noimages,noplayers').split(',')

/** Content processes of other WebKit browsers, found before this run launches its own. */
let bystanders = new Set<string>()

const PHOTO_PATH = join(tmpdir(), 'feed-memory-photo.jpg')
const CLIP_PATH = join(tmpdir(), 'feed-memory-clip.mp4')

function makeMedia() {
  if (!existsSync(PHOTO_PATH)) {
    execFileSync('magick', ['-size', '1080x1350', 'plasma:', '-quality', '85', PHOTO_PATH])
  }
  if (!existsSync(CLIP_PATH)) {
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=720x1280:rate=30',
      '-t',
      '8',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      CLIP_PATH,
    ])
  }
  return { photo: readFileSync(PHOTO_PATH), clip: readFileSync(CLIP_PATH) }
}

function contentPids(): string[] {
  try {
    return execFileSync('pgrep', ['-f', 'ms-playwright/webkit.*WebContent'], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .filter(Boolean)
  } catch {
    return []
  }
}

/** Footprint in MB of the largest WebKit content process this run started. */
function footprintMb(): number {
  const pids = contentPids().filter((pid) => !bystanders.has(pid))
  let max = 0
  for (const pid of pids) {
    try {
      const out = execFileSync('footprint', ['-p', pid], { encoding: 'utf8' })
      const match = /Footprint: ([\d.]+) (KB|MB|GB)/.exec(out)
      if (!match) continue
      const value = Number(match[1]) / (match[2] === 'KB' ? 1024 : match[2] === 'GB' ? 1 / 1024 : 1)
      max = Math.max(max, value)
    } catch {
      // the process exited between pgrep and footprint
    }
  }
  return Math.round(max)
}

async function loadFeed(page: Page) {
  let stalled = 0
  let count = 0
  while (stalled < 40 && count < TARGET) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight))
    await page.waitForTimeout(150)
    const next = await page.locator(POSTS).count()
    stalled = next === count ? stalled + 1 : 0
    count = next
  }
  // Let lazy media near the screen finish loading and decoding.
  await page.waitForTimeout(2000)
  return count
}

const CHANGES: Record<string, string> = {
  asis: '',
  noimages: `
    const gif = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
    for (const source of document.querySelectorAll('main picture source')) source.remove()
    for (const img of document.querySelectorAll('main img')) {
      img.removeAttribute('srcset')
      img.src = gif
    }`,
  novt: 'delete Document.prototype.startViewTransition',
  sort: '',
  backlink: '',
  noplayers: `
    for (const video of document.querySelectorAll('main video')) {
      video.pause()
      video.removeAttribute('src')
      for (const source of video.querySelectorAll('source')) source.remove()
      video.load()
    }`,
}

async function run(variant: string, media: { photo: Buffer; clip: Buffer }) {
  bystanders = new Set(contentPids())
  const browser = await webkit.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 393, height: 852 },
      deviceScaleFactor: DPR,
      hasTouch: true,
      isMobile: true,
    })
    await page.route(OFFSITE, (route) => {
      const request = route.request()
      if (request.resourceType() === 'image') {
        return route.fulfill({ body: media.photo, contentType: 'image/jpeg' })
      }
      if (request.resourceType() === 'media' && /\.mp4|DASH_/.test(request.url())) {
        return route.fulfill({ body: media.clip, contentType: 'video/mp4' })
      }
      return route.abort()
    })
    await page.addInitScript('globalThis.__name = (fn) => fn')
    await page.goto(`${APP_URL}/`)
    if (!(await page.evaluate(() => matchMedia('(pointer: coarse)').matches))) {
      throw new Error('the page is not emulating a touch device')
    }
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home')
    await page.locator(POSTS).first().waitFor()

    if (variant === 'backlink') {
      // /settings, then its breadcrumb back to the first page of the feed.
      await page.goto(`${APP_URL}/settings`)
      const crumb = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link')
      await crumb.waitFor()
      await page.waitForTimeout(2000)
      const before = footprintMb()
      await crumb.click()
      await page.waitForURL(/\/home$/)
      await page.locator(POSTS).first().waitFor()
      let peak = before
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(100)
        peak = Math.max(peak, footprintMb())
      }
      const shown = await page.locator(POSTS).count()
      console.log(
        `${variant.padEnd(9)} posts=${shown} settings=${before}MB home=${peak}MB (+${peak - before})`,
      )
      return
    }

    const posts = await loadFeed(page)
    const counts = await page.evaluate(() => ({
      images: document.querySelectorAll('main img').length,
      decoded: [...document.querySelectorAll('main img')].filter(
        (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 1,
      ).length,
      videos: document.querySelectorAll('main video[src], main video source[src]').length,
    }))
    if (CHANGES[variant]) await page.evaluate(CHANGES[variant]!)
    await page.waitForTimeout(1000)
    const feed = footprintMb()

    if (variant === 'sort') {
      await page
        .getByRole('button', { name: /^Sort by:/ })
        .first()
        .click()
      await page.getByRole('link', { name: 'Top', exact: true }).first().click()
      // A click that misses would read as no growth, the same as a working fix.
      await page.waitForURL(/[?&]sort=top/)
      let sortPeak = feed
      for (let i = 0; i < 40; i++) {
        await page.waitForTimeout(100)
        sortPeak = Math.max(sortPeak, footprintMb())
      }
      console.log(
        `${variant.padEnd(9)} posts=${posts} feed=${feed}MB sort=${sortPeak}MB (+${sortPeak - feed})`,
      )
      return
    }

    // The post nearest the top of the screen, tapped on its title or its subreddit.
    const found = await page.evaluate(
      ([selector, tap]) => {
        const post = [...document.querySelectorAll(selector!)].find(
          (item) => item.getBoundingClientRect().bottom > 120,
        )
        const link = post?.querySelector<HTMLAnchorElement>(
          tap === 'sub' ? 'a[href^="/r/"]:not([href*="/comments/"])' : 'a[href*="/comments/"]',
        )
        link?.setAttribute('data-tap', '')
        return Boolean(link)
      },
      [POSTS, TAP],
    )
    if (!found) throw new Error('no link to tap near the top of the screen')
    await page.locator('[data-tap]').click()
    let peak = feed
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(100)
      peak = Math.max(peak, footprintMb())
    }
    const path = new URL(page.url()).pathname
    if (path.includes('/comments/') !== (TAP === 'post')) {
      throw new Error(`the tap went somewhere unexpected: ${page.url()}`)
    }
    // The feed stays in the page when the post opens over it.
    const feedKept = await page.locator(POSTS).count()
    const after = footprintMb()

    // Back to the feed, as the post page's breadcrumb or a swipe does.
    await page.goBack()
    let backPeak = after
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(100)
      backPeak = Math.max(backPeak, footprintMb())
    }
    console.log(
      `${variant.padEnd(9)} posts=${posts} imgs=${counts.images} decoded=${counts.decoded} ` +
        `videos=${counts.videos} tap=${TAP} feedKept=${feedKept} feed=${feed}MB open=${peak}MB (+${peak - feed}) ` +
        `post=${after}MB back=${backPeak}MB (+${backPeak - after})`,
    )
  } finally {
    await browser.close()
  }
}

async function main() {
  const media = makeMedia()
  for (let i = 0; i < RUNS; i++) {
    for (const variant of VARIANTS) {
      if (!(variant in CHANGES)) throw new Error(`unknown variant ${variant}`)
      await run(variant, media)
    }
  }
  console.log('ok')
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
