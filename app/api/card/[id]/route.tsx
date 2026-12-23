import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

import { LINK_CARD_SIZES, LinkCard, type LinkCardShape } from '@/components/design/post/link-card'
import { logger } from '@/lib/logger'
import {
  fontCoverage,
  latinOnly,
  loadTitleFonts,
  withoutEmoji,
  type TitleFont,
} from '@/lib/reddit/card-fonts'
import { downloadCardPicture } from '@/lib/reddit/card-picture'
import { getLinkCard } from '@/lib/reddit/link-card'
import { processMap, sweepEvery } from '@/lib/reddit/process-map'
import { SHARE_IMAGE } from '@/lib/site'

/*
 * The preview picture of a shared post. No reader is signed in, so it shows only what
 * `getLinkCard` gives everyone, and anything it can't draw gets the site's own picture.
 */

const font = await readFile(join(process.cwd(), 'assets/fonts/RedditSans-Bold.ttf'))
const covers = fontCoverage(font)
const logo = `data:image/png;base64,${await readFile(join(process.cwd(), 'app/icon.png'), 'base64')}`

const PICTURE_MAX_BYTES = 5 * 1024 * 1024
const ICON_MAX_BYTES = 1024 * 1024
/** Each draw holds its pictures and a bitmap in memory, so only a few run at once. */
const MAX_DRAWS = 4
const DRAW_WAIT_MS = 5000
const CARD_MS = 30 * 60_000
const FAILED_MS = 60_000
/** Pictures saved at once, and their total size. One can reach 2 MB. */
const MAX_SAVED = 200
const MAX_SAVED_BYTES = 64 * 1024 * 1024

type Card = Exclude<Awaited<ReturnType<typeof getLinkCard>>, 'general'>

interface SavedPicture {
  /** The card it shows. Once the post is read again, it is drawn again. */
  card: Card
  /** Null when it couldn't be drawn. */
  png: Promise<ArrayBuffer | null>
  bytes: number
  expiresAt: number
}

class TooSlow extends Error {}

const saved = processMap<SavedPicture>('card-pictures')
let drawing = 0

function cacheFor(seconds: number) {
  return { 'Cache-Control': `public, max-age=${seconds}`, 'X-Robots-Tag': 'noindex' }
}

/** The site's own picture, in place of the post's. */
function generalCard(seconds = FAILED_MS / 1000): Response {
  return new Response(null, {
    status: 307,
    headers: { Location: SHARE_IMAGE.url, ...cacheFor(seconds) },
  })
}

function sweepPictures(now: number): void {
  for (const [key, { expiresAt }] of saved) if (expiresAt <= now) saved.delete(key)
}

/** Drops the pictures asked for longest ago until both limits hold. */
function trimPictures(): void {
  let bytes = 0
  for (const entry of saved.values()) bytes += entry.bytes
  for (const [key, entry] of saved) {
    if (saved.size <= MAX_SAVED && bytes <= MAX_SAVED_BYTES) return
    saved.delete(key)
    bytes -= entry.bytes
  }
}

/** `png`, given up after `DRAW_WAIT_MS`. The drawing itself can't be stopped. */
async function inTime(png: Promise<ArrayBuffer>): Promise<ArrayBuffer> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TooSlow('Drawing the card took too long')), DRAW_WAIT_MS)
  })
  try {
    return await Promise.race([png, late])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Downloads what the card shows and draws it. If drawing a title card fails, it is tried without
 * the title's emoji, then with only its Latin text. `png` is null when there is nothing to show.
 * `degraded` means something it should show didn't download. It holds a place in `drawing` until
 * the image library is done, however long that takes.
 */
async function drawCard(card: Card, shape: LinkCardShape) {
  drawing++
  let work: Promise<unknown> = Promise.resolve()
  function draw(props: Parameters<typeof LinkCard>[0], fonts: TitleFont[]) {
    // `ImageResponse` draws as it is read, so reading it here catches a failure.
    const png = new ImageResponse(<LinkCard {...props} />, {
      ...LINK_CARD_SIZES[shape],
      fonts: [{ name: 'Reddit Sans', data: font, weight: 700, style: 'normal' }, ...fonts],
    }).arrayBuffer()
    work = png
    return inTime(png)
  }
  try {
    // Only a card without a picture shows its title.
    const loadText = () => loadTitleFonts(card.title, covers)
    const [picture, communityIcon, early] = await Promise.all([
      downloadCardPicture(card.picture?.src ?? null, PICTURE_MAX_BYTES),
      downloadCardPicture(card.communityIcon, ICON_MAX_BYTES),
      card.picture ? null : loadText(),
    ])
    const text = picture
      ? { title: card.title, fonts: [], failed: false }
      : (early ?? (await loadText()))
    const degraded = Boolean(
      text.failed || (card.picture && !picture) || (card.communityIcon && !communityIcon),
    )
    if (!picture && !text.title) return { png: null, degraded }
    const props = { ...card, communityIcon, logo, picture, shape, title: text.title }
    try {
      return { png: await draw(props, text.fonts), degraded }
    } catch (error) {
      // A card with a picture shows no title, so another title can't help.
      if (picture) throw error
      let failure = error
      let tried = text.title
      const retries: Array<[title: string, fonts: TitleFont[]]> = [
        [withoutEmoji(text.title), text.fonts],
        [latinOnly(text.title, covers), []],
      ]
      for (const [title, fonts] of retries) {
        if (failure instanceof TooSlow) break
        if (title === tried || !title) continue
        tried = title
        try {
          return { png: await draw({ ...props, title }, fonts), degraded: true }
        } catch (next) {
          failure = next
        }
      }
      throw failure
    }
  } finally {
    const free = () => {
      drawing--
    }
    void work.then(free, free)
  }
}

/** A new drawing of `card`, shared by everyone who asks while it is saved. */
function savePicture(card: Card, shape: LinkCardShape): SavedPicture {
  // No end while it is being drawn.
  const entry: SavedPicture = { card, png: Promise.resolve(null), bytes: 0, expiresAt: Infinity }
  entry.png = drawCard(card, shape).then(
    ({ png, degraded }) => {
      entry.bytes = png?.byteLength ?? 0
      entry.expiresAt = Date.now() + (degraded ? FAILED_MS : CARD_MS)
      trimPictures()
      return png
    },
    (error: unknown) => {
      logger.warn('[card] drawing failed', { error: String(error).slice(0, 200) })
      entry.expiresAt = Date.now() + FAILED_MS
      return null
    },
  )
  return entry
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const shape = request.nextUrl.searchParams.get('shape') === 'wide' ? 'wide' : 'square'
  const { id } = await params
  // Asked first every time, so a saved picture never outlives what the card may show.
  const card = await getLinkCard(id)
  if (card === 'general') return generalCard()

  const key = `${id}:${shape}`
  let entry = saved.get(key)
  if (!entry || entry.card !== card || entry.expiresAt <= Date.now()) {
    if (drawing >= MAX_DRAWS) return generalCard()
    entry = savePicture(card, shape)
  }
  // Re-inserted, so the Map stays ordered by last request.
  saved.delete(key)
  saved.set(key, entry)
  sweepEvery('card-pictures', sweepPictures)
  trimPictures()

  const png = await entry.png
  const seconds = Math.max(0, Math.floor((entry.expiresAt - Date.now()) / 1000))
  if (!png) return generalCard(seconds)
  return new Response(png, { headers: { 'Content-Type': 'image/png', ...cacheFor(seconds) } })
}
