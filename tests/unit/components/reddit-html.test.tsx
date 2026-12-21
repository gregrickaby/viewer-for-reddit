import { describe, expect, it } from 'vitest'

import { RedditHtml } from '@/components/reddit-html'
import { renderServer } from '@/tests/helpers/render-server'
import { html } from '@/tests/helpers/views'

describe('RedditHtml', () => {
  it('renders sanitized HTML with optional classes', async () => {
    expect(await renderServer(<RedditHtml html={html('<p>Hi</p>')} />)).toBe(
      '<div class="root" data-reddit-html=""><p>Hi</p></div>',
    )
    expect(await renderServer(<RedditHtml className="x" html={html('<p>Hi</p>')} />)).toBe(
      '<div class="root x" data-reddit-html=""><p>Hi</p></div>',
    )
  })
})
