import { describe, expect, it } from 'vitest'

import { LiveVersionLink } from '@/components/design/post/live-version-link'
import { renderServer } from '@/tests/helpers/render-server'

describe('LiveVersionLink', () => {
  it('opens the post on Reddit in a new tab', async () => {
    const out = await renderServer(<LiveVersionLink href="https://sh.reddit.com/r/nfl" />)
    expect(out).toContain('href="https://sh.reddit.com/r/nfl"')
    expect(out).toContain('target="_blank"')
    expect(out).toContain('rel="noopener noreferrer"')
    expect(out).toContain('View live version on Reddit')
  })
})
