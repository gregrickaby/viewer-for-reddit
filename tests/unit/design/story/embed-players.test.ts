import { describe, expect, it } from 'vitest'

import { REDGIFS, YOUTUBE } from '@/components/design/story/embed-players'
import { resolveMedia } from '@/lib/media/detect'
import { Link } from '@/lib/reddit/schemas/link'
import type { PostMedia } from '@/lib/view-models'
import { sample, type Sample } from '@/tests/helpers/fixtures'

/** The embed the app builds for a link post pointed at `url`. */
function appEmbed(url: string) {
  const value: Sample = sample(
    'Link',
    (v) => v.is_self === false && !v.removed_by_category && !v.is_video,
  )
  Object.assign(value, {
    url,
    url_overridden_by_dest: url,
    is_gallery: false,
    media: null,
    secure_media: null,
  })
  delete value.preview
  const media = resolveMedia(Link.parse(value))
  expect(media.type).toBe('embed')
  return (media as Extract<PostMedia, { type: 'embed' }>).embed
}

describe('the story embed players', () => {
  it.each([
    ['YouTube', YOUTUBE],
    ['Redgifs', REDGIFS],
  ])('%s matches what the app builds for the same link', (_name, story) => {
    const built = appEmbed(story.href)
    expect(story.player.src).toBe(built.iframeSrc)
    expect(story.player.allow).toBe(built.allow)
    expect(story.player.sandbox).toBe(built.sandbox)
  })
})
