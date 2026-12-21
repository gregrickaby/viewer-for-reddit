/*
 * QA for the view transitions in WebKit and Chromium, light and dark, at 375, 768 and
 * 1280px (touch at 375 only). Five flows: open a post, go back, a post card's subreddit
 * link (`nav-forward`), a `BackLink` (`nav-back`), and a sort change. Each flow wraps
 * `document.startViewTransition` to record the transition types, every element with a
 * `view-transition-name` (and its size), and the animations on the root snapshots.
 *
 *   npx tsx tools/qa/view-transitions.ts [engine: webkit|chromium] [width] [--reuse] [--flows=open-post,back,subreddit-link,back-link,sort]
 *
 * Starts the mock Reddit on port 4013 and `next dev` on port 3103. Saves a screenshot
 * taken mid-transition per flow and engine (375 light, 1280 dark) under test-results/qa/.
 * Prints one line per flow and combination, then `ok` or what failed.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, webkit, type BrowserType, type Page } from '@playwright/test'

import { appEnv } from '@/playwright.config'

const APP_PORT = 3103
const MOCK_PORT = 4013
const APP_URL = `http://localhost:${APP_PORT}`
const MOCK_URL = `http://localhost:${MOCK_PORT}`
const OUT = 'test-results/qa'

const ENGINES: Record<string, BrowserType> = { webkit, chromium }
const argv = process.argv.slice(2)
/** `--reuse`: use servers already running on the ports above, and leave them up. */
const REUSE = argv.includes('--reuse')
const [onlyEngine, onlyWidth] = argv.filter((arg) => !arg.startsWith('--'))
/** `--flows=open-post,sort`: run only these flows. */
const ONLY_FLOWS = argv
  .find((arg) => arg.startsWith('--flows='))
  ?.slice(8)
  .split(',')
const WIDTHS = onlyWidth ? [Number(onlyWidth)] : [375, 768, 1280]

const children: ChildProcess[] = []
const failures: string[] = []
const shots: string[] = []
let largest = { name: 'none', height: 0, where: '' }

/** Starts a server. The promise rejects with its stderr if it exits early. */
function start(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<never> {
  const child = spawn(command, args, { env, stdio: ['ignore', 'ignore', 'pipe'], detached: true })
  children.push(child)
  let stderr = ''
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-2000)
  })
  return new Promise((_, reject) => {
    child.on('exit', (code) =>
      reject(new Error(`${command} ${args.join(' ')} exited (${code}):\n${stderr}`)),
    )
  })
}

function stopAll() {
  for (const child of children) {
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM')
    } catch {
      // already gone
    }
  }
}

async function waitFor(url: string, timeoutMs: number) {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).status < 500) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${url} did not answer within ${timeoutMs / 1000}s`)
}

interface Named {
  name: string
  width: number
  height: number
  /** Tag, class, data attributes, and parent, to find the component. */
  desc: string
}

interface Capture {
  types: string[]
  named: Named[]
  /** Animation names found on the root pseudo-elements. */
  old: string[]
  new: string[]
  /** Every pseudo-element animation, as `pseudo=name`. */
  all: string[]
  /** The root snapshots' `translate` while held at half-way. */
  held: string
}

/*
 * Wraps `startViewTransition`, records each transition, and can hold one mid-flight.
 * A string, not a function: tsx adds `__name` helpers to functions, which the page lacks.
 */
const INSTRUMENT = `
(() => {
  const w = window
  w.__vt = []
  w.__hold = false
  w.__held = false
  const names = () => {
    const found = []
    for (const el of document.querySelectorAll('*')) {
      if (el === document.documentElement) continue
      const name = getComputedStyle(el).getPropertyValue('view-transition-name')
      if (name && name !== 'none') {
        const box = el.getBoundingClientRect()
        const data = [...el.attributes]
          .filter((a) => a.name.startsWith('data-') || a.name === 'id')
          .map((a) => a.name + '=' + a.value.slice(0, 30))
        const parent = el.parentElement
        found.push({
          name,
          width: Math.round(box.width),
          height: Math.round(box.height),
          desc:
            el.tagName.toLowerCase() +
            '.' +
            String(el.className).slice(0, 60) +
            ' [' +
            data.join(' ') +
            '] in ' +
            (parent ? parent.tagName.toLowerCase() + '.' + String(parent.className).slice(0, 40) : ''),
        })
      }
    }
    return found
  }
  const rootAnimations = (which) => {
    const found = new Set()
    for (const animation of document.getAnimations()) {
      const effect = animation.effect
      if (effect && effect.pseudoElement === '::view-transition-' + which + '(root)') {
        found.add(animation.animationName || '?')
      }
    }
    if (found.size === 0) {
      const style = getComputedStyle(document.documentElement, '::view-transition-' + which + '(root)')
      for (const name of style.animationName.split(',')) found.add('style:' + name.trim())
    }
    return [...found]
  }
  const original = document.startViewTransition && document.startViewTransition.bind(document)
  if (!original) return
  document.startViewTransition = (arg) => {
    const before = names()
    const transition = original(arg)
    const record = { types: [], named: before, old: [], new: [], all: [], held: '' }
    w.__vt.push(record)
    transition.ready
      .then(() => {
        record.types = [...(transition.types || [])]
        record.named.push(...names())
        record.old = rootAnimations('old')
        record.new = rootAnimations('new')
        record.all = document.getAnimations().filter((a) => a.effect && a.effect.pseudoElement).map((a) => a.effect.pseudoElement + '=' + a.animationName)
        if (w.__hold) {
          const animations = document.getAnimations().filter((a) => a.effect && a.effect.pseudoElement)
          for (const animation of animations) {
            animation.pause()
            animation.currentTime = Number(animation.effect.getComputedTiming().endTime || 0) * 0.5
          }
          const root = document.documentElement
          record.held = ['old', 'new'].map((which) => which + ' ' + getComputedStyle(root, '::view-transition-' + which + '(root)').translate).join(', ')
          w.__held = true
          w.__hold = false
          w.__paused = (w.__paused || []).concat(animations)
          w.__release = () => {
            for (const animation of w.__paused) animation.play()
            w.__paused = []
          }
        }
      })
      .catch(() => {})
    return transition
  }
})()
`

interface Combo {
  engine: string
  scheme: 'light' | 'dark'
  width: number
}

async function runFlow(
  page: Page,
  combo: Combo,
  flow: string,
  expect: 'slide' | 'fade' | 'any',
  action: () => Promise<void>,
  problems: string[],
) {
  if (ONLY_FLOWS && !ONLY_FLOWS.includes(flow)) {
    // Still run the step, so the next flow starts where it expects to.
    await action()
    await page.waitForTimeout(1500)
    return
  }
  const tag = `${combo.engine} ${combo.scheme} ${combo.width} ${flow}`
  const shoot =
    (combo.width === 375 && combo.scheme === 'light') ||
    (combo.width === 1280 && combo.scheme === 'dark')
  await page.evaluate((hold) => {
    const w = window as unknown as Record<string, unknown>
    ;(w.__release as (() => void) | undefined)?.()
    w.__vt = []
    w.__held = false
    w.__hold = hold
  }, shoot)
  await action()
  const flowProblems: string[] = []
  const ran = await page
    .waitForFunction(
      () => ((window as unknown as { __vt: Capture[] }).__vt?.length ?? 0) > 0,
      undefined,
      { timeout: 8000 },
    )
    .then(() => true)
    .catch(() => false)
  if (!ran && expect === 'any') {
    console.log(`pass ${tag}: no view transition (a history traversal)`)
    return
  }
  if (!ran) {
    failures.push(`${tag}: no view transition ran`)
    console.log(`FAIL ${tag}: no view transition ran`)
    return
  }
  if (shoot) {
    const held = await page
      .waitForFunction(() => (window as unknown as { __held: boolean }).__held, undefined, {
        timeout: 4000,
      })
      .then(() => true)
      .catch(() => false)
    const file = path.join(OUT, `${combo.engine}-${combo.scheme}-${combo.width}-${flow}.png`)
    await page.screenshot({ path: file })
    shots.push(`${file}${held ? '' : ' (not held)'}`)
    await page.evaluate(() => (window as unknown as { __release?: () => void }).__release?.())
  }
  await page.waitForTimeout(1200)
  const captures = await page.evaluate(() => (window as unknown as { __vt: Capture[] }).__vt)
  const viewport = page.viewportSize()!.height
  for (const capture of captures) {
    for (const named of capture.named) {
      if (named.height > largest.height) {
        largest = { name: named.name, height: named.height, where: tag }
      }
      if (named.height > viewport * 2) {
        console.log(`  tall: ${named.name} ${named.height}px ${named.desc}`)
        flowProblems.push(`${named.name} is ${named.height}px tall`)
      }
    }
  }
  const slide = (names: string[]) => names.some((n) => n.includes('slide-x'))
  const directional = captures.find((c) => c.types.some((t) => t.startsWith('nav-')))
  const last = (expect === 'slide' ? directional : captures.at(-1)) ?? captures.at(-1)!
  const types = [...new Set(captures.flatMap((c) => c.types))]
  if (expect === 'slide') {
    if (!directional) {
      flowProblems.push('no nav-forward or nav-back transition')
    } else if (!slide(last.old) || !slide(last.new)) {
      flowProblems.push(`no slide-x on root (old ${last.old}, new ${last.new})`)
    }
  } else if (expect === 'fade') {
    // The browser doesn't list the UA fade-in on `new(root)`, so only the old side is proof.
    if (!last.old.some((name) => name.includes('fade')) || slide(last.old) || slide(last.new)) {
      flowProblems.push(`no root crossfade (old ${last.old}, new ${last.new})`)
    }
  }
  flowProblems.push(...problems.splice(0))
  console.log(
    `  pseudo animations: ${JSON.stringify(captures.map((c) => c.all.filter((a) => a.includes('(root)'))))}`,
  )
  const held = captures.map((c) => c.held).filter(Boolean)
  const detail = `${held.length ? `held at ${held.join(' | ')}; ` : ''}${captures.length} transitions, types [${types}] old [${last.old}] new [${last.new}] named [${[
    ...new Set(captures.flatMap((c) => c.named.map((n) => `${n.name}:${n.height}`))),
  ]}]`
  if (flowProblems.length) {
    failures.push(`${tag}: ${flowProblems.join('; ')}`)
    console.log(`FAIL ${tag}: ${flowProblems.join('; ')} | ${detail}`)
  } else {
    console.log(`pass ${tag}: ${detail}`)
  }
}

async function runCombo(combo: Combo) {
  const browser = await ENGINES[combo.engine]!.launch()
  const touch = combo.width === 375
  const problems: string[] = []
  try {
    const context = await browser.newContext({
      baseURL: APP_URL,
      colorScheme: combo.scheme,
      viewport: { width: combo.width, height: touch ? 812 : 900 },
      hasTouch: touch,
      isMobile: touch && combo.engine !== 'firefox',
    })
    const page = await context.newPage()
    await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
    page.on('console', (message) => {
      // Aborted offsite media reports as a console error with an offsite location.
      if (message.type() === 'error' && message.location().url.startsWith(APP_URL))
        problems.push(`console: ${message.text().slice(0, 160)}`)
    })
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message.slice(0, 160)}`))
    page.on('requestfailed', (request) => {
      if (request.url().startsWith(APP_URL) && !request.failure()?.errorText.includes('abort')) {
        problems.push(`failed ${request.url()}: ${request.failure()?.errorText}`)
      }
    })
    page.on('response', (response) => {
      if (response.url().startsWith(APP_URL) && response.status() >= 400) {
        problems.push(`${response.status()} ${response.url()}`)
      }
    })
    await page.addInitScript({ content: INSTRUMENT })
    const press = (locator: ReturnType<Page['locator']>) =>
      touch ? locator.tap() : locator.click()

    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
    await page.waitForURL('**/home', { timeout: 120_000 })
    await page.locator('main article h2 a').first().waitFor()
    for (let i = 0; i < 20; i++) {
      if ((await page.locator('main article').count()) >= 50) break
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await page.waitForTimeout(400)
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2))
    await page.waitForTimeout(400)
    problems.length = 0

    const visibleTitle = async () => {
      const titles = page.locator('main article h2 a')
      const index = await titles.evaluateAll((links) =>
        links.findIndex((link) => {
          const box = link.getBoundingClientRect()
          return box.width > 0 && box.top > 80 && box.bottom < window.innerHeight - 80
        }),
      )
      return titles.nth(Math.max(index, 0))
    }

    await runFlow(
      page,
      combo,
      'open-post',
      // Main starts no view transition here: a post opens in `PostStack` or over the page
      // (ADR 0004). The flow only checks that nothing named is taller than 2x the viewport.
      'any',
      async () => {
        await press(await visibleTitle())
        await page.waitForURL(/\/comments\//)
      },
      problems,
    )
    await page.locator('#comments article').first().waitFor()
    await runFlow(
      page,
      combo,
      'back',
      'any',
      async () => {
        await page.goBack()
        await page.waitForURL(/\/home$/)
      },
      problems,
    )
    await page.locator('main article h2 a').first().waitFor()
    await runFlow(
      page,
      combo,
      'subreddit-link',
      'slide',
      async () => {
        const links = page.locator('main article a[href^="/r/"]:not([href*="/comments/"])')
        const index = await links.evaluateAll((all) =>
          all.findIndex((link) => {
            const box = link.getBoundingClientRect()
            return box.width > 0 && box.top > 60 && box.bottom < window.innerHeight - 20
          }),
        )
        await press(links.nth(Math.max(index, 0)))
        await page.waitForURL(/\/r\//)
      },
      problems,
    )
    await page.goto('/settings')
    await runFlow(
      page,
      combo,
      'back-link',
      'slide',
      async () => {
        await press(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link'))
        await page.waitForURL(/\/home$/)
      },
      problems,
    )
    await page.locator('main article h2 a').first().waitFor()
    await runFlow(
      page,
      combo,
      'sort',
      'fade',
      async () => {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.waitForTimeout(500)
        await press(page.getByRole('button', { name: /^Sort by:/ }).first())
        await press(page.locator('#home-sort').getByRole('link').nth(1))
        await page.waitForURL(/sort=|\/top|\/hot|\/new/)
      },
      problems,
    )
  } finally {
    await browser.close()
  }
}

async function main() {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      stopAll()
      process.exit(130)
    })
  }
  mkdirSync(OUT, { recursive: true })
  const exited: Promise<never> = REUSE
    ? new Promise<never>(() => {})
    : Promise.race([
        start('npx', ['tsx', 'e2e/mock-reddit/server.ts'], {
          ...process.env,
          MOCK_REDDIT_PORT: String(MOCK_PORT),
        }),
        start('npx', ['next', 'dev', '-p', String(APP_PORT)], {
          ...process.env,
          ...appEnv,
          BASE_URL: APP_URL,
          REDDIT_REDIRECT_URI: `${APP_URL}/api/auth/callback/reddit`,
          REDDIT_API_BASE: MOCK_URL,
          REDDIT_WWW_BASE: MOCK_URL,
        }),
      ])
  await Promise.race([
    exited,
    waitFor(`${MOCK_URL}/__mock/state`, 30_000).then(() => waitFor(APP_URL, 120_000)),
  ])

  const work = (async () => {
    for (const engine of Object.keys(ENGINES)) {
      if (onlyEngine && onlyEngine !== engine) continue
      for (const scheme of ['light', 'dark'] as const) {
        for (const width of WIDTHS) {
          try {
            await runCombo({ engine, scheme, width })
          } catch (error) {
            const message = `${engine} ${scheme} ${width}: ${error instanceof Error ? error.message.split('\n')[0] : error}`
            failures.push(message)
            console.log(`FAIL ${message}`)
          }
        }
      }
    }
  })()
  await Promise.race([exited, work])

  console.log(`largest named element: ${largest.name} ${largest.height}px (${largest.where})`)
  console.log(`screenshots:\n${shots.join('\n')}`)
  if (failures.length) {
    throw new Error(`${failures.length} failed:\n${failures.join('\n')}`)
  }
  console.log('ok')
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(stopAll)
