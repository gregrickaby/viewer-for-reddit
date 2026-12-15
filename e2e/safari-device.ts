/**
 * The `frames` flick from `e2e/feed-scroll.ts`, in Safari on an iPhone connected by cable.
 *
 * Needs, once: Settings > Apps > Safari > Advanced > Web Inspector and Remote Automation
 * on the iPhone, and `safaridriver --enable` on the Mac. The app must be reachable from
 * the iPhone over HTTPS (its cookies are `Secure`), and so must the mock's sign-in page,
 * for example `next dev --experimental-https` with a certificate the iPhone trusts for the
 * Mac's LAN address, `BASE_URL` set to that origin, and `REDDIT_WWW_BASE` set to the mock
 * on the same address. Next blocks dev assets for other hosts, so the address has to be in
 * `allowedDevOrigins` while you measure.
 *
 * Usage:
 *   APP_URL=https://192.168.1.10:3145 npx tsx e2e/safari-device.ts [--dark] [--cold] [--runs=3]
 *
 * Prints the page's resting frame interval (16.7ms means Safari renders the page at 60Hz,
 * 8.3ms at 120Hz), then one line of frame stats per run, then `ok`.
 */
import { spawn } from 'node:child_process'

import { FLICK, flick, frameStats, type FlickRecord } from './flick'

const APP_URL = process.env.APP_URL
const PORT = 4797
const DRIVER = `http://localhost:${PORT}`

if (!APP_URL) {
  console.log('Set APP_URL to the app as the iPhone reaches it, such as https://192.168.1.10:3145')
  process.exit(1)
}

const args = process.argv.slice(2)
const dark = args.includes('--dark')
const warm = !args.includes('--cold')
const runs = Number(args.find((arg) => arg.startsWith('--runs='))?.slice(7) ?? 3)

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${DRIVER}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = (await response.json()) as { value: T & { error?: string; message?: string } }
  if (!response.ok) throw new Error(`${method} ${path}: ${json.value.error} ${json.value.message}`)
  return json.value
}

/** tsx names functions with a `__name` helper the page doesn't have. */
const PRELUDE = 'var __name = (fn) => fn;'

function run<T>(session: string, source: string, ...params: unknown[]): Promise<T> {
  return call<T>('POST', `/session/${session}/execute/async`, {
    script: `${PRELUDE} const done = arguments[arguments.length - 1];
      Promise.resolve((${source}).apply(null, Array.from(arguments).slice(0, -1))).then(done, (error) => done({ error: String(error) }))`,
    args: params,
  })
}

async function until(check: () => Promise<boolean>, what: string, ms = 30_000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`timed out waiting for ${what}`)
}

/** Runs in the page: the median requestAnimationFrame interval over 2 seconds at rest. */
function restingInterval(): Promise<number> {
  return new Promise((resolve) => {
    const intervals: number[] = []
    let last = 0
    const step = (now: number) => {
      if (last) intervals.push(now - last)
      last = now
      if (intervals.length < 120) requestAnimationFrame(step)
      else resolve(intervals.sort((a, b) => a - b)[60]!)
    }
    requestAnimationFrame(step)
  })
}

/** Runs in the page: scrolls a screen at a time until the feed holds `target` posts. */
function loadFeed(selector: string, target: number): Promise<number> {
  return new Promise((resolve) => {
    let stalled = 0
    let count = 0
    const tick = () => {
      window.scrollBy(0, window.innerHeight)
      const next = document.querySelectorAll(selector).length
      const root = document.documentElement
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 2
      stalled = next === count && atBottom ? stalled + 1 : 0
      count = next
      if ((count >= target && atBottom) || stalled > 60) resolve(count)
      else setTimeout(tick, 100)
    }
    tick()
  })
}

/** Safari takes a few seconds to let go of the last session, so retry while it's paired. */
async function newSession(): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { sessionId } = await call<{ sessionId: string }>('POST', '/session', {
        capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS' } },
      })
      return sessionId
    } catch (error) {
      if (attempt === 6 || !String(error).includes('already paired')) throw error
      await new Promise((resolve) => setTimeout(resolve, 10_000))
    }
  }
}

async function signedInSession(): Promise<string> {
  const sessionId = await newSession()
  await call('POST', `/session/${sessionId}/timeouts`, { script: 180_000, pageLoad: 60_000 })
  await call('POST', `/session/${sessionId}/url`, { url: `${APP_URL}/` })
  const path = () =>
    call<string>('POST', `/session/${sessionId}/execute/sync`, {
      script: 'return location.pathname',
      args: [],
    })
  if ((await path()) !== '/home') {
    const missing = await call<string | null>('POST', `/session/${sessionId}/execute/sync`, {
      script: `const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Sign in with Reddit'));
        if (!button) return location.href + ' | ' + document.title + ' | ' + document.body.innerText.slice(0, 200);
        button.click(); return null`,
      args: [],
    })
    if (missing) throw new Error(`no sign-in button on the iPhone's page: ${missing}`)
    await until(async () => (await path().catch(() => '')) === '/home', 'the feed after sign-in')
  }
  return sessionId
}

const driver = spawn('safaridriver', ['--port', String(PORT)], { stdio: 'inherit' })
let session: string | undefined
try {
  await until(
    () =>
      fetch(`${DRIVER}/status`).then(
        (response) => response.ok,
        () => false,
      ),
    'safaridriver',
  )
  session = await signedInSession()
  const agent = await call<string>('POST', `/session/${session}/execute/sync`, {
    script: 'return navigator.userAgent',
    args: [],
  })
  console.log(agent)
  console.log(`resting frame interval: ${await run<number>(session, restingInterval.toString())}ms`)

  const label = ['Safari on iPhone', dark ? 'dark' : 'light', warm ? 'warm' : 'cold'].join(', ')
  let passed = true
  for (let index = 1; index <= runs; index++) {
    if (index > 1) await call('POST', `/session/${session}/url`, { url: `${APP_URL}/home` })
    await run(
      session,
      `(theme) => { document.documentElement.dataset.theme = theme }`,
      dark ? 'dark' : 'light',
    )
    if (warm) await run(session, loadFeed.toString(), FLICK.selector, FLICK.target)
    await run(
      session,
      '() => new Promise((resolve) => { scrollTo(0, 0); setTimeout(resolve, 1000) })',
    )
    const record = await run<FlickRecord | null>(session, flick.toString(), FLICK)
    if (record && 'error' in record) {
      console.log(label, index, `the flick threw: ${String(record.error)}`)
      passed = false
      continue
    }
    if (!record?.intervals) {
      // The script's page went away: a reload, or Safari's web process crashing.
      const where = await call<string>('POST', `/session/${session}/execute/sync`, {
        script: 'return location.href + " " + document.querySelectorAll("article").length',
        args: [],
      })
      console.log(label, index, `the page went away mid-flick (now ${where} posts)`)
      passed = false
      continue
    }
    console.log(label, index, JSON.stringify(frameStats(record)))
    if (record.timedOut || record.posts < FLICK.target) {
      console.log(`only ${record.posts} posts; start the mock with MOCK_FEED_COPIES=6`)
      passed = false
      break
    }
  }
  if (passed) console.log('ok')
  process.exitCode = passed ? 0 : 1
} finally {
  if (session) await call('DELETE', `/session/${session}`).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 3000))
  driver.kill()
}
