import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

import { LINK_CARD_SIZES, LinkCard, type LinkCardShape } from '@/components/design/post/link-card'
import { logger } from '@/lib/logger'
import { downloadCardPicture } from '@/lib/reddit/card-picture'
import { getLinkCard } from '@/lib/reddit/link-card'
import { SHARE_IMAGE } from '@/lib/site'

/*
 * The preview picture of a shared post. No reader is signed in, so it shows only what
 * `getLinkCard` gives everyone, and anything it can't draw gets the site's own picture.
 */

const font = await readFile(join(process.cwd(), 'assets/fonts/RedditSans-Bold.ttf'))
const logo = `data:image/png;base64,${await readFile(join(process.cwd(), 'app/icon.png'), 'base64')}`

const PICTURE_MAX_BYTES = 5 * 1024 * 1024
const ICON_MAX_BYTES = 1024 * 1024
/** Each draw holds its pictures and a bitmap in memory, so only a few run at once. */
const MAX_DRAWS = 4
const DRAW_WAIT_MS = 5000
const CARD_SECONDS = 30 * 60
const FAILED_SECONDS = 60

/** All but Latin text: emoji and other scripts need a download, and Arabic fails to draw. */
const NOT_LATIN = /[^\p{Script=Latin}\x20-\x7e\u2018-\u201f\u2026]/gu

let drawing = 0

function cacheFor(seconds: number) {
  return { 'Cache-Control': `public, max-age=${seconds}`, 'X-Robots-Tag': 'noindex' }
}

/** The site's own picture, in place of the post's. */
function generalCard(seconds: number): Response {
  return new Response(null, {
    status: 307,
    headers: { Location: SHARE_IMAGE.url, ...cacheFor(seconds) },
  })
}

/** The PNG's bytes. `ImageResponse` draws as it is read, so reading it here catches a failure. */
async function draw(props: Parameters<typeof LinkCard>[0], shape: LinkCardShape) {
  const image = new ImageResponse(<LinkCard {...props} />, {
    ...LINK_CARD_SIZES[shape],
    fonts: [{ name: 'Reddit Sans', data: font, weight: 700, style: 'normal' }],
  })
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Drawing the card took too long')), DRAW_WAIT_MS)
  })
  try {
    return await Promise.race([image.arrayBuffer(), late])
  } finally {
    clearTimeout(timer)
  }
}

/** `draw`, and if that fails, once more with only the title's Latin text. */
async function drawCard(props: Parameters<typeof LinkCard>[0], shape: LinkCardShape) {
  try {
    return await draw(props, shape)
  } catch (error) {
    const title = props.title.replace(NOT_LATIN, '')
    if (title === props.title) throw error
    return draw({ ...props, title }, shape)
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const shape = request.nextUrl.searchParams.get('shape') === 'wide' ? 'wide' : 'square'
  const { id } = await params
  const card = await getLinkCard(id)
  if (card === 'general') return generalCard(FAILED_SECONDS)
  if (drawing >= MAX_DRAWS) return generalCard(FAILED_SECONDS)

  drawing++
  try {
    const [picture, communityIcon] = await Promise.all([
      downloadCardPicture(card.picture?.src ?? null, PICTURE_MAX_BYTES),
      downloadCardPicture(card.communityIcon, ICON_MAX_BYTES),
    ])
    const png = await drawCard({ ...card, communityIcon, logo, picture, shape }, shape)
    // A card missing a picture it should have is drawn again soon.
    const missing = (card.picture && !picture) || (card.communityIcon && !communityIcon)
    return new Response(png, {
      headers: {
        'Content-Type': 'image/png',
        ...cacheFor(missing ? FAILED_SECONDS : CARD_SECONDS),
      },
    })
  } catch (error) {
    logger.warn('[card] drawing failed', { error: String(error).slice(0, 200) })
    return generalCard(FAILED_SECONDS)
  } finally {
    drawing--
  }
}
