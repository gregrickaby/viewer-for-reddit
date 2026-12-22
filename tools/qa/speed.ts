/*
 * Is the new design as fast as 10.0.0? Measures a production server that is already running
 * against the mock Reddit: LCP, CLS, JavaScript and HTML bytes for six pages, each loaded
 * cold 5 times (the median is kept, and every LCP, to tell a gap from noise), with Lighthouse's mobile throttling (562.5ms latency,
 * 1.47Mbps down, 675Kbps up, a 4x slower CPU, a 412x823 screen). It also says whether /multis
 * and /subreddits download the video player or hls.js, and how many bytes the launch picture
 * links add to the HTML. Pictures from other hosts are all answered with one local file, at
 * once, so compare runs with each other and not with a field measurement.
 *
 * Usage (from this branch's root):
 *   npx tsx tools/qa/speed.ts <label> <app url> [out.json]
 *   npx tsx tools/qa/speed.ts --compare <a.json> <b.json>
 *
 * To compare this branch with tag 10.0.0:
 *
 * 1. A separate checkout of the tag, from this branch's root:
 *      git worktree add ../reddit-viewer-10 10.0.0
 *      (cd ../reddit-viewer-10 && npm ci)
 * 2. Terminal 1, the mock. Run this branch's for both, so both get the same data:
 *      MOCK_REDDIT_PORT=4010 npx tsx e2e/mock-reddit/server.ts
 * 3. Terminal 2, the app, with the e2e environment (the same lines for both checkouts):
 *      export BASE_URL=http://localhost:3100 \
 *        REDDIT_REDIRECT_URI=http://localhost:3100/api/auth/callback/reddit \
 *        REDDIT_API_BASE=http://localhost:4010 REDDIT_WWW_BASE=http://localhost:4010 \
 *        REDDIT_CLIENT_ID=e2e-client REDDIT_CLIENT_SECRET=e2e-secret \
 *        SESSION_SECRET=e2e-session-secret-that-is-long-enough-000 \
 *        DD_APPLICATION_ID= DD_CLIENT_TOKEN= DD_API_KEY= \
 *        USER_AGENT='web-app:viewer-for-reddit:e2e (by u/fixture_user)'
 *    In this branch:       npm run build && npm start -- -p 3100
 * 4. Terminal 3, in this branch:
 *      npx tsx tools/qa/speed.ts redesign http://localhost:3100 test-results/speed/redesign.json
 * 5. Stop the app in terminal 2. There, with the same environment:
 *      cd ../reddit-viewer-10 && npm run build && npm start -- -p 3100
 * 6. Terminal 3, still in this branch:
 *      npx tsx tools/qa/speed.ts 10.0.0 http://localhost:3100 test-results/speed/10.0.0.json
 *      npx tsx tools/qa/speed.ts --compare test-results/speed/10.0.0.json test-results/speed/redesign.json
 * 7. git worktree remove ../reddit-viewer-10
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium, type Browser, type BrowserContextOptions, type Page } from '@playwright/test'

/** `SPEED_RUNS=1` is for trying the script out. */
const RUNS = Number(process.env.SPEED_RUNS) || 5
const THROTTLE = {
  offline: false,
  latency: 562.5,
  downloadThroughput: (1474.56 * 1024) / 8,
  uploadThroughput: (675 * 1024) / 8,
}
const CPU_SLOWDOWN = 4
const PHONE: BrowserContextOptions = {
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 1.75,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: 'block',
}
/** Strings that survive minification: one in every HLS player, one only in hls.js. */
const PLAYER_MARK = 'application/vnd.apple.mpegurl'
const HLS_MARK = 'hlsManifestParsed'
/** A launch picture link, as a tag and as it is repeated in the page's flight data. */
const LAUNCH_LINKS = [
  /<link\b[^>]*apple-touch-startup-image[^>]*>/g,
  /\[\\"\$\\",\\"link\\",\\"[^"\\]*\\",\{\\"rel\\":\\"apple-touch-startup-image\\".*?\}\]/g,
]

interface Measure {
  lcp: number
  cls: number
  js: number
  html: number
  launchBytes: number
  launchGzipBytes: number
  player: boolean
  hls: boolean
}

interface Result {
  label: string
  runs: number
  pages: Record<string, Measure & { path: string; lcps?: number[] }>
}

/** Collects LCP and the worst window of layout shifts, as web-vitals counts them. */
const OBSERVE = `
  window.__name = (f) => f
  window.__speed = { lcp: 0, cls: 0 }
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__speed.lcp = entry.startTime
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  let sum = 0, first = 0, last = 0
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue
      if (entry.startTime - last > 1000 || entry.startTime - first > 5000) {
        sum = 0
        first = entry.startTime
      }
      last = entry.startTime
      sum += entry.value
      window.__speed.cls = Math.max(window.__speed.cls, sum)
    }
  }).observe({ type: 'layout-shift', buffered: true })
`

/** Answers every picture from another host with one local file, and drops the rest. */
async function keepLocal(page: Page, picture: Buffer) {
  await page.route(/^https?:\/\/(?!localhost[:/]|127\.0\.0\.1[:/])/, (route) =>
    route.request().resourceType() === 'image'
      ? route.fulfill({ contentType: 'image/png', body: picture })
      : route.abort(),
  )
}

function launchCost(html: string) {
  const without = LAUNCH_LINKS.reduce((text, links) => text.replace(links, ''), html)
  return {
    launchBytes: Buffer.byteLength(html) - Buffer.byteLength(without),
    launchGzipBytes: gzipSync(html).length - gzipSync(without).length,
  }
}

async function load(
  browser: Browser,
  url: string,
  state: BrowserContextOptions['storageState'],
  picture: Buffer,
): Promise<Measure> {
  const context = await browser.newContext({ ...PHONE, storageState: state })
  const page = await context.newPage()
  await page.addInitScript(OBSERVE)
  await keepLocal(page, picture)
  const session = await context.newCDPSession(page)
  await session.send('Network.enable')
  await session.send('Network.emulateNetworkConditions', THROTTLE)
  await session.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN })

  const scripts = new Map<string, { bytes: number; text: string }>()
  const pending: Promise<void>[] = []
  let html = 0
  let source = ''
  page.on('requestfinished', (request) => {
    const type = request.resourceType()
    if (type !== 'script' && type !== 'document') return
    pending.push(
      (async () => {
        const response = await request.response()
        if (!response || response.status() >= 300) return
        const { responseBodySize } = await request.sizes()
        const text = (await response.body()).toString()
        if (type === 'script') scripts.set(request.url(), { bytes: responseBodySize, text })
        else {
          html = responseBodySize
          source = text
        }
      })().catch(() => {}),
    )
  })

  const response = await page.goto(url, { waitUntil: 'load', timeout: 60_000 })
  const asked = new URL(url).pathname
  if (!response?.ok() || new URL(page.url()).pathname !== asked) {
    throw new Error(`${asked} answered ${response?.status()} at ${new URL(page.url()).pathname}`)
  }
  // A page that keeps polling never goes quiet, so this only waits so long.
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(500)
  await Promise.all(pending)
  const vitals = await page.evaluate(
    () => (window as unknown as { __speed: { lcp: number; cls: number } }).__speed,
  )
  await context.close()

  const all = [...scripts.values()]
  return {
    ...vitals,
    js: all.reduce((total, script) => total + script.bytes, 0),
    html,
    ...launchCost(source),
    player: all.some(({ text }) => text.includes(PLAYER_MARK) && !text.includes(HLS_MARK)),
    hls: all.some(({ text }) => text.includes(HLS_MARK)),
  }
}

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!
}

function summarize(runs: Measure[]): Measure {
  const of = (key: 'lcp' | 'cls' | 'js' | 'html' | 'launchBytes' | 'launchGzipBytes') =>
    median(runs.map((run) => run[key]))
  return {
    lcp: Math.round(of('lcp')),
    cls: Number(of('cls').toFixed(3)),
    js: of('js'),
    html: of('html'),
    launchBytes: of('launchBytes'),
    launchGzipBytes: of('launchGzipBytes'),
    player: runs.some((run) => run.player),
    hls: runs.some((run) => run.hls),
  }
}

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)}KB`
}

function yes(value: boolean): string {
  return value ? 'yes' : 'no'
}

/** The lowest and highest of the runs. A result saved before they were kept has none. */
function range(lcps: number[] | undefined): string {
  return lcps?.length ? `${Math.min(...lcps)}-${Math.max(...lcps)}ms` : ''
}

function print(result: Result) {
  console.log(`\n${result.label}, median of ${result.runs}`)
  console.table(
    Object.fromEntries(
      Object.entries(result.pages).map(([name, page]) => [
        name,
        {
          LCP: `${page.lcp}ms`,
          'LCP range': range(page.lcps),
          CLS: page.cls,
          JS: kb(page.js),
          HTML: kb(page.html),
        },
      ]),
    ),
  )
  for (const name of ['multis', 'subreddits']) {
    const page = result.pages[name]!
    console.log(`/${name}: video player ${yes(page.player)}, hls.js ${yes(page.hls)}`)
  }
  const home = result.pages.home!
  console.log(
    `launch picture links on Home: ${kb(home.launchBytes)} of HTML, ${kb(home.launchGzipBytes)} gzipped`,
  )
}

function compare(files: string[]) {
  const [a, b] = files.map((file) => JSON.parse(readFileSync(file, 'utf8')) as Result)
  const change = (from: number, to: number, unit: (value: number) => string) =>
    `${unit(from)} -> ${unit(to)} (${to >= from ? '+' : '-'}${unit(Math.abs(to - from))})`
  console.log(`${a!.label} -> ${b!.label}`)
  console.table(
    Object.fromEntries(
      Object.entries(a!.pages).map(([name, from]) => {
        const to = b!.pages[name]!
        return [
          name,
          {
            LCP: change(from.lcp, to.lcp, (v) => `${v}ms`),
            'LCP ranges': `${range(from.lcps)} -> ${range(to.lcps)}`,
            CLS: change(from.cls, to.cls, (v) => String(Number(v.toFixed(3)))),
            JS: change(from.js, to.js, kb),
            HTML: change(from.html, to.html, kb),
          },
        ]
      }),
    ),
  )
}

async function measure(label: string, app: string, out: string) {
  const picture = readFileSync(path.join('public', 'icons', 'icon-512.png'))
  const started = Date.now()
  const browser = await chromium.launch()
  try {
    // Sign in once, unthrottled, and find the post to measure.
    const context = await browser.newContext({ ...PHONE, baseURL: app })
    const page = await context.newPage()
    await keepLocal(page, picture)
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home')
    await page.goto('/r/pics')
    const link = page.locator('main a[href*="/comments/"]').first()
    const post = new URL((await link.getAttribute('href'))!, app).pathname
    const signedIn = await context.storageState()
    await context.close()

    const pages: [string, string, typeof signedIn | undefined][] = [
      ['landing', '/', undefined],
      ['home', '/home', signedIn],
      ['community', '/r/pics', signedIn],
      ['post', post, signedIn],
      ['multis', '/multis', signedIn],
      ['subreddits', '/subreddits', signedIn],
    ]
    const result: Result = { label, runs: RUNS, pages: {} }
    for (const [name, where, state] of pages) {
      const runs: Measure[] = []
      for (let run = 0; run < RUNS; run++) {
        runs.push(await load(browser, new URL(where, app).href, state, picture))
      }
      const lcps = runs.map((run) => Math.round(run.lcp))
      result.pages[name] = { path: where, ...summarize(runs), lcps }
      console.log(`measured ${name} (${where})`)
    }
    mkdirSync(path.dirname(out), { recursive: true })
    writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`)
    print(result)
    console.log(`ok ${out} (${Math.round((Date.now() - started) / 1000)}s)`)
  } finally {
    await browser.close()
  }
}

const [first, second, third] = process.argv.slice(2)
if (first === '--compare' && second && third) compare([second, third])
else if (first && second && first !== '--compare') {
  await measure(first, second, third ?? `test-results/speed/${first}.json`)
} else {
  console.log('usage: speed.ts <label> <app url> [out.json] | --compare <a.json> <b.json>')
  process.exitCode = 1
}
