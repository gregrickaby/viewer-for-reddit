/*
 * Generates the home-screen icons and the link-preview image from
 * components/brand/snoo.svg, so they all match.
 *
 * Usage: npx tsx tools/generate-brand-images.ts
 *
 * Renders each image in Playwright's Chromium (already a devDependency) and
 * prints `ok` when every file is written. Loads Reddit Sans from Google Fonts
 * for the share image, so it needs a network connection.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

import { SITE } from '@/lib/site'

const ROOT = path.join(import.meta.dirname, '..')
const ORANGERED = '#ff4500'
const SURFACE_PAGE = '#0e0e10'

/*
 * The Snoo artwork without its own orangered disc: the icon background
 * already is that color, and the share image draws its own tile.
 */
const SNOO_DISC = '<circle cx="128" cy="128" r="128" fill="#FF4500"></circle>'
const snooSource = readFileSync(path.join(ROOT, 'components/brand/snoo.svg'), 'utf8')
if (!snooSource.includes(SNOO_DISC)) {
  throw new Error('components/brand/snoo.svg changed: its orangered disc was not found')
}
const snoo = snooSource.replace(SNOO_DISC, '')

/*
 * Share of the canvas the 256-unit Snoo viewBox takes up. Its farthest point,
 * the antenna ball, sits 0.42 of the viewBox from the center, so these keep
 * the art 0.34 and 0.30 of the canvas from the center: inside the rounded
 * square iOS cuts, and inside the 0.4 radius safe zone of a maskable icon.
 */
const ICON_SCALE = 0.8
const MASKABLE_SCALE = 0.72

function iconHtml(scale: number): string {
  return `<!doctype html>
<html><head><style>
  html, body { margin: 0; height: 100%; background: ${ORANGERED}; }
  body { display: grid; place-items: center; }
  svg { width: ${scale * 100}vmin; height: ${scale * 100}vmin; display: block; }
</style></head><body>${snoo}</body></html>`
}

function shareHtml(): string {
  return `<!doctype html>
<html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Reddit+Sans:wght@700&display=block">
<style>
  html, body { margin: 0; height: 100%; background: ${SURFACE_PAGE}; }
  body {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 40px; font-family: 'Reddit Sans', sans-serif;
  }
  .tile {
    width: 300px; height: 300px; border-radius: 68px; background: ${ORANGERED};
    display: grid; place-items: center;
  }
  .tile svg { width: 240px; height: 240px; display: block; }
  h1 { margin: 0; color: #fff; font-size: 64px; font-weight: 700; letter-spacing: -0.01em; }
</style></head>
<body><div class="tile">${snoo}</div><h1>${SITE.name}</h1></body></html>`
}

const IMAGES = [
  { file: 'app/apple-icon.png', width: 180, height: 180, html: iconHtml(ICON_SCALE) },
  { file: 'public/icons/icon-192.png', width: 192, height: 192, html: iconHtml(ICON_SCALE) },
  { file: 'public/icons/icon-512.png', width: 512, height: 512, html: iconHtml(ICON_SCALE) },
  {
    file: 'public/icons/icon-512-maskable.png',
    width: 512,
    height: 512,
    html: iconHtml(MASKABLE_SCALE),
  },
  {
    file: 'public/social-share.png',
    width: 1200,
    height: 630,
    html: shareHtml(),
    needsFont: true,
  },
]

/** Runs in the page. `document.fonts.check()` can't tell: it returns true when no face matches. */
function hasRedditSans(): boolean {
  return [...document.fonts].some(
    (face) => face.family.replaceAll('"', '') === 'Reddit Sans' && face.status === 'loaded',
  )
}

const browser = await chromium.launch()
try {
  for (const image of IMAGES) {
    const page = await browser.newPage({
      viewport: { width: image.width, height: image.height },
      deviceScaleFactor: 1,
    })
    await page.setContent(image.html, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    if (image.needsFont && !(await page.evaluate(hasRedditSans))) {
      throw new Error(`${image.file}: Reddit Sans did not load from Google Fonts`)
    }
    await page.screenshot({ path: path.join(ROOT, image.file), omitBackground: false })
    await page.close()
  }
  console.log('ok')
} finally {
  await browser.close()
}
