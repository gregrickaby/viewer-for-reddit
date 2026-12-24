import { Window } from 'happy-dom'
import { describe, expect, it } from 'vitest'

import ImageViewerPage from '@/app/(public)/reddit-image-viewer/page'
import { renderServer } from '@/tests/helpers/render-server'

describe('image viewer page', () => {
  it('says how to use the video keys', async () => {
    const html = await renderServer(<ImageViewerPage />)
    const page = new new Window().DOMParser().parseFromString(html, 'text/html')
    expect(page.body.textContent.replace(/\s+/g, ' ')).toContain(
      'To use the video keys, click the video or its play button first. Without a mouse, press Tab until you reach the play button, then press Enter.',
    )
  })
})
