import { describe, expect, it } from 'vitest'

import { bodyReveal, PostBodyText, revealReason } from '@/components/thread/post-body'
import { renderServer } from '@/tests/helpers/render-server'
import { html, imageSet, postView } from '@/tests/helpers/views'

const flags = (overrides: Partial<ReturnType<typeof postView>['flags']>) => ({
  nsfw: false,
  spoiler: false,
  stickied: false,
  locked: false,
  archived: false,
  ...overrides,
})

describe('revealReason', () => {
  it('covers a spoiler always and NSFW only when blurring is on', () => {
    expect(revealReason(postView({ flags: flags({ spoiler: true }) }), false)).toBe('spoiler')
    expect(revealReason(postView({ flags: flags({ nsfw: true }) }), true)).toBe('nsfw')
    expect(revealReason(postView({ flags: flags({ nsfw: true }) }), false)).toBeNull()
  })
})

describe('bodyReveal', () => {
  it('leaves a spoiler text post to the card cover, and keeps other reveals', () => {
    expect(bodyReveal(postView({ flags: flags({ spoiler: true }) }), true)).toBeNull()
    expect(
      bodyReveal(
        postView({ flags: flags({ spoiler: true }), media: { type: 'image', image: imageSet() } }),
        true,
      ),
    ).toBe('spoiler')
  })
})

describe('PostBodyText', () => {
  it('renders the body as formatted post text', async () => {
    const out = await renderServer(<PostBodyText html={html('<p>Final</p>')} reveal={null} />)
    expect(out).toMatch(/data-place="post"[\s\S]*Final/)
  })

  it('keeps text with inline media behind the reveal', async () => {
    const out = await renderServer(
      <PostBodyText html={html('<p><span data-inline-media></span></p>')} reveal="spoiler" />,
    )
    expect(out).toContain('<details')
  })
})

describe('the reveal label', () => {
  it.each([
    ['nsfw', 'NSFW'],
    ['spoiler', 'Spoiler'],
  ] as const)('names a %s reveal', async (reveal, label) => {
    const out = await renderServer(
      <PostBodyText html={html('<p><span data-inline-media></span></p>')} reveal={reveal} />,
    )
    expect(out).toMatch(new RegExp(`>${label}</span><span[^>]*>Show</span><span[^>]*>Hide</span>`))
  })
})
