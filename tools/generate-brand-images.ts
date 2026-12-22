/*
 * Generates the home-screen icons, the one-color icon, the iPhone and iPad launch pictures and
 * the link-preview image from components/brand/snoo.svg, so they all match.
 *
 * Usage: npx tsx tools/generate-brand-images.ts
 *
 * Renders each image in Playwright's Chromium (already a devDependency) and
 * prints `ok` and the launch pictures' total size when every file is written. The share image
 * uses the device font, so run it on macOS.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Browser } from '@playwright/test'

import { LAUNCH_SCREENS, PAGE_COLORS } from '@/lib/launch-screens'
import { SITE } from '@/lib/site'

import { encodePng, readRgb } from './lib/png'

const ROOT = path.join(import.meta.dirname, '..')
const ORANGERED = '#ff4500'
const SURFACE_PAGE = PAGE_COLORS.dark
/** The launch screen's round logo, in points. */
const LAUNCH_LOGO = 96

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

/**
 * The logo's own outline (ears, head and antenna) with the eyes and mouth cut out, for launchers
 * that color the icon themselves. Only the alpha channel matters to them.
 */
function monochromeHtml(scale: number): string {
  const paths = [...snooSource.matchAll(/<path d="([^"]+)" fill="([^"]+)">/g)].map(
    ([, d, fill]) => ({ d: d!, fill: fill! }),
  )
  const draw = (match: RegExp, color: string) =>
    paths
      .filter(({ fill }) => match.test(fill))
      .map(({ d }) => `<path d="${d}" fill="${color}"/>`)
      .join('')
  const outline = draw(/paint[01267]_/, '#fff')
  const holes = draw(/^#842123$|^#BBCFDA$|^white$|paint[345]_/, '#000')
  return `<!doctype html>
<html><head><style>
  html, body { margin: 0; height: 100%; }
  body { display: grid; place-items: center; }
  svg { width: ${scale * 100}vmin; height: ${scale * 100}vmin; display: block; }
</style></head><body><svg viewBox="0 0 256 256">
  <mask id="face"><rect width="256" height="256" fill="#fff"/>${holes}</mask>
  <g mask="url(#face)">${outline}</g>
</svg></body></html>`
}

function launchHtml(background: string, ratio: number): string {
  return `<!doctype html>
<html><head><style>
  html, body { margin: 0; height: 100%; background: ${background}; }
  body { display: grid; place-items: center; }
  svg { width: ${LAUNCH_LOGO * ratio}px; height: ${LAUNCH_LOGO * ratio}px; display: block; }
</style></head><body>${snooSource}</body></html>`
}

function shareHtml(): string {
  return `<!doctype html>
<html><head>
<style>
  html, body { margin: 0; height: 100%; background: ${SURFACE_PAGE}; }
  body {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 40px; font-family: -apple-system, system-ui, sans-serif;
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
  },
  {
    file: 'public/icons/icon-512-monochrome.png',
    width: 512,
    height: 512,
    html: monochromeHtml(MASKABLE_SCALE),
    transparent: true,
  },
]

/** Launch pictures are flat color around a small logo, so re-encoding makes them tiny. */
async function writeLaunchScreens(browser: Browser): Promise<number> {
  mkdirSync(path.join(ROOT, 'public/icons/launch'), { recursive: true })
  let bytes = 0
  for (const screen of LAUNCH_SCREENS) {
    const page = await browser.newPage({
      viewport: { width: screen.width, height: screen.height },
      deviceScaleFactor: 1,
    })
    await page.setContent(launchHtml(PAGE_COLORS[screen.theme], screen.ratio))
    const png = encodePng(readRgb(await page.screenshot()))
    writeFileSync(path.join(ROOT, 'public', screen.url), png)
    bytes += png.length
    await page.close()
  }
  return bytes
}

const browser = await chromium.launch()
try {
  for (const image of IMAGES) {
    const page = await browser.newPage({
      viewport: { width: image.width, height: image.height },
      deviceScaleFactor: 1,
    })
    await page.setContent(image.html, { waitUntil: 'networkidle' })
    await page.screenshot({
      path: path.join(ROOT, image.file),
      omitBackground: image.transparent ?? false,
    })
    await page.close()
  }
  const bytes = await writeLaunchScreens(browser)
  console.log(`ok (${LAUNCH_SCREENS.length} launch pictures, ${Math.round(bytes / 1024)} KB)`)
} finally {
  await browser.close()
}
