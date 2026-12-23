import 'server-only'

import { logger } from '@/lib/logger'
import { safeMediaUrl } from '@/lib/media/url'
import type { ImageSet, PostMedia } from '@/lib/view-models'

import { withAppToken } from './app-token'
import { redditFetch } from './client'
import { RedditForbiddenError, RedditNotFoundError } from './errors'
import { parseListing, parseResponse } from './listing'
import { mapPost } from './mappers/post'
import { isThingId } from './names'
import { processMap, sweepEvery } from './process-map'
import { crosspostParent, LinkThing, type RedditLink } from './schemas/link'
import { CommentsResponse } from './schemas/responses'

/*
 * What a shared post's link preview shows. No reader is signed in, so the post is read with the
 * app's own token, and everyone is shown the same card: public fields only.
 */

interface LinkCardView {
  title: string
  community: string
  /** Null while the community hides the post's votes. */
  score: number | null
  numComments: number
  isVideo: boolean
  picture: { src: string; width: number; height: number } | null
  communityIcon: string | null
}

/** `'general'` is the site's own card, with nothing from the post. */
type LinkCard = LinkCardView | 'general'

const CARD_MS = 30 * 60_000
const FAILED_MS = 60_000
/** Preview bots give up quickly, and the general card is better than none. */
const WAIT_MS = 2000
const READ_WINDOW_MS = 60_000
const READS_PER_WINDOW = 60
/** A decoded picture takes 4 bytes a pixel, so a very tall one could take 100 MB or more. */
const MAX_PICTURE_PIXELS = 8_000_000
/** Cards held at once. */
export const MAX_CARDS = 1000

/** Community types anyone can read. */
const PUBLIC_TYPES = new Set(['public', 'restricted', 'user'])

const cards = processMap<{ card: Promise<LinkCard>; expiresAt: number }>('link-cards')
const reads = processMap<number[]>('link-card-reads')

function sweepCards(now: number): void {
  for (const [id, { expiresAt }] of cards) if (expiresAt <= now) cards.delete(id)
}

/** Counts one read against the limit everyone shares, or says it is spent. */
function spendRead(now: number): boolean {
  const recent = (reads.get('all') ?? []).filter((at) => now - at < READ_WINDOW_MS)
  if (recent.length >= READS_PER_WINDOW) return false
  reads.set('all', [...recent, now])
  return true
}

/** The card for the post `id`, saved for everyone who asks for it. Never throws. */
export function getLinkCard(id: string): Promise<LinkCard> {
  if (!isThingId(id)) return Promise.resolve('general')
  const now = Date.now()
  const saved = cards.get(id)
  if (saved && saved.expiresAt > now) return saved.card
  if (!spendRead(now)) return Promise.resolve('general')

  // No end while the read is running, so everyone who asks meanwhile shares it.
  const entry = { card: Promise.resolve<LinkCard>('general'), expiresAt: Infinity }
  entry.card = readInTime(id).then(
    (card) => {
      entry.expiresAt = Date.now() + CARD_MS
      return card
    },
    (error: unknown) => {
      // A missing or private post is an answer. Anything else means cards are failing.
      if (!(error instanceof RedditNotFoundError || error instanceof RedditForbiddenError)) {
        logger.warn('[reddit:link-card] read failed', {
          error: error instanceof Error ? error.name : 'unknown',
        })
      }
      entry.expiresAt = Date.now() + FAILED_MS
      return 'general'
    },
  )
  // Re-inserted, so the Map stays ordered by last read and the oldest goes first.
  cards.delete(id)
  cards.set(id, entry)
  sweepEvery('link-cards', sweepCards)
  while (cards.size > MAX_CARDS) cards.delete(cards.keys().next().value!)
  return entry.card
}

/** `readCard`, given up after `WAIT_MS`, the wait for a token included. */
function readInTime(id: string): Promise<LinkCard> {
  const signal = AbortSignal.timeout(WAIT_MS)
  const late = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  })
  return Promise.race([readCard(id, signal), late])
}

async function readCard(id: string, signal: AbortSignal): Promise<LinkCard> {
  const path = `/comments/${id}`
  const json = await withAppToken((token) =>
    redditFetch(path, { token, query: { limit: 1, sr_detail: 'true' }, signal }),
  )
  const [postListing] = parseResponse(json, CommentsResponse, path)
  const link = parseListing(postListing, LinkThing, path).items[0]
  if (!link) throw new RedditNotFoundError()
  return toCard(link.data)
}

/** NSFW, quarantined or removed. */
function isHidden(link: RedditLink): boolean {
  return Boolean(
    link.over_18 ||
    link.sr_detail?.over_18 ||
    link.sr_detail?.over18 ||
    link.quarantine ||
    link.removed_by_category,
  )
}

/** Anyone can read the community, and Reddit says it isn't quarantined. */
function isPublic(link: RedditLink): boolean {
  return PUBLIC_TYPES.has(link.subreddit_type ?? '') && link.quarantine === false
}

/** Whether Reddit says if the community is NSFW and if the post was removed. */
function isKnown(link: RedditLink): boolean {
  const communityNsfw = link.sr_detail?.over_18 ?? link.sr_detail?.over18
  return typeof communityNsfw === 'boolean' && link.removed_by_category !== undefined
}

function toCard(link: RedditLink): LinkCard {
  // A crosspost shows its original's picture, so the original counts too.
  const parent = crosspostParent(link)
  if (link.crosspost_parent && !parent) return 'general'
  if (!isKnown(link) || !isPublic(link) || isHidden(link)) return 'general'
  if (parent && (!isPublic(parent) || parent.removed_by_category === undefined || isHidden(parent)))
    return 'general'

  const post = mapPost(link)
  const spoiler = link.spoiler || parent?.spoiler
  return {
    title: post.title,
    community: post.subreddit,
    score: post.hideScore ? null : post.score,
    numComments: post.numComments,
    // An embed with a fixed height is an audio player.
    isVideo:
      post.media.type === 'video' ||
      (post.media.type === 'embed' && post.media.embed.height === null),
    picture: spoiler ? null : pictureOf(stillOf(post.media)),
    communityIcon: post.communityIcon ?? null,
  }
}

/** The still picture that stands for a post's media. */
function stillOf(media: PostMedia): ImageSet | null {
  switch (media.type) {
    case 'image':
      return media.image
    case 'animated':
      return media.poster ?? media.gif
    case 'video':
    case 'embed':
      return media.poster
    case 'link':
      return media.thumbnail
    case 'gallery':
      return stillOf(media.items[0]!.media)
    case 'none':
      return null
  }
}

/**
 * The widest rendition a card needs that stays under `MAX_PICTURE_PIXELS`. Cards download from
 * Reddit's hosts only, and some embeds' stills are elsewhere.
 */
function pictureOf(image: ImageSet | null): LinkCardView['picture'] {
  if (!image) return null
  const renditions = image.cardSrcSet.split(', ').map((rendition) => {
    const [src, descriptor] = rendition.split(' ')
    const width = Number.parseInt(descriptor!, 10)
    return { src: src!, width, height: Math.round((width * image.height) / image.width) }
  })
  return (
    renditions.findLast(
      ({ src, width, height }) => safeMediaUrl(src) && width * height <= MAX_PICTURE_PIXELS,
    ) ?? null
  )
}
