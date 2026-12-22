import { describe, expect, it } from 'vitest'

import { processingMedia } from '@/lib/media/processing'
import { mapPost } from '@/lib/reddit/mappers/post'
import { Link, type RedditLink } from '@/lib/reddit/schemas/link'
import sample from '@/tests/fixtures/reddit/things/Link/0000.json'

const link = (overrides: Record<string, unknown>): RedditLink =>
  Link.parse({
    ...sample,
    url: 'https://v.redd.it/abc',
    url_overridden_by_dest: 'https://v.redd.it/abc',
    domain: 'v.redd.it',
    post_hint: undefined,
    preview: undefined,
    media: null,
    secure_media: null,
    media_metadata: undefined,
    gallery_data: undefined,
    is_gallery: false,
    is_self: false,
    removed_by_category: null,
    crosspost_parent_list: [],
    ...overrides,
  })

const gallery = (overrides: Record<string, unknown> = {}) =>
  link({
    url: 'https://www.reddit.com/gallery/abc',
    url_overridden_by_dest: 'https://www.reddit.com/gallery/abc',
    domain: 'reddit.com',
    is_gallery: true,
    gallery_data: { items: [{ media_id: 'a' }, { media_id: 'b' }] },
    ...overrides,
  })

describe('a post Reddit is still processing', () => {
  it.each([
    ['a video with no media yet', link({}), 'video'],
    ['a gallery with no list of pictures', gallery({ gallery_data: null }), 'gallery'],
    ['a gallery with no picture data', gallery(), 'gallery'],
    [
      'a gallery with unprocessed pictures',
      gallery({ media_metadata: { a: { status: 'unprocessed' }, b: { status: 'unprocessed' } } }),
      'gallery',
    ],
  ])('marks %s', (_, post, kind) => {
    expect(mapPost(post).processing).toBe(kind)
  })

  it('waits for nothing on a removed post', () => {
    expect(processingMedia(link({ removed_by_category: 'moderator' }))).toBeNull()
  })

  it.each([
    [
      'a gallery with a failed picture',
      gallery({ media_metadata: { a: { status: 'failed' }, b: { status: 'failed' } } }),
    ],
    ['a removed video', link({ removed_by_category: 'moderator' })],
    [
      'an ordinary link',
      link({
        url: 'https://example.com',
        url_overridden_by_dest: undefined,
        domain: 'example.com',
      }),
    ],
    [
      'a video that is ready',
      link({
        secure_media: {
          reddit_video: {
            hls_url: 'https://v.redd.it/abc/HLSPlaylist.m3u8',
            fallback_url: 'https://v.redd.it/abc/DASH_480.mp4',
            width: 640,
            height: 480,
          },
        },
      }),
    ],
  ])('leaves %s alone', (_, post) => {
    expect(mapPost(post).processing).toBeUndefined()
  })
})
