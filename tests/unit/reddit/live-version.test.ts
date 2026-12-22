import { describe, expect, it } from 'vitest'

import { splitLiveVersion } from '@/lib/reddit/live-version'
import { mapPost } from '@/lib/reddit/mappers/post'
import { Link } from '@/lib/reddit/schemas/link'
import { sample } from '@/tests/helpers/fixtures'

const URL_ = 'https://sh.reddit.com/r/nfl/comments/abc123/game_thread/'
const anchor = (href = URL_) => `<a href="${href}">Click here to view the full post</a>`
const SENTENCE = 'This post contains content not supported on old Reddit.'
const md = (inner: string) => `<!-- SC_OFF --><div class="md">${inner}\n</div><!-- SC_ON -->`
const TABLE = '<table><tbody><tr><td>KC</td><td>7</td></tr></tbody></table>'

describe('splitLiveVersion', () => {
  it('takes the closing sentence and its link off, and keeps the rest', () => {
    const split = splitLiveVersion(md(`${TABLE}\n\n<p>${SENTENCE} ${anchor()}</p>`))
    expect(split.liveUrl).toBe(URL_)
    expect(split.html).toContain(TABLE)
    expect(split.html).not.toContain('not supported')
    expect(split.html).not.toContain('<p>')
  })

  it.each([
    ['text before it in the same paragraph', `<p>Enjoy. ${SENTENCE} ${anchor()}</p>`],
    ['the link in its own paragraph', `<p>Enjoy. ${SENTENCE}</p>\n\n<p>${anchor()}</p>`],
    [
      'only "Click here" linked',
      `<p>Enjoy. ${SENTENCE} <a href="${URL_}">Click here</a> to view the full post.</p>`,
    ],
  ])('works with %s', (_name, inner) => {
    const split = splitLiveVersion(md(inner))
    expect(split.liveUrl).toBe(URL_)
    expect(split.html).toContain('Enjoy.')
    expect(split.html).not.toContain('Click here')
  })

  it.each([
    ['the phrase mid-text', `<p>${SENTENCE} ${anchor()}</p>\n<p>More text.</p>`],
    ['words after the link', `<p>${SENTENCE} ${anchor()} and more</p>`],
    ['no link', `<p>${SENTENCE} Click here to view the full post</p>`],
    ['a link off Reddit', `<p>${SENTENCE} ${anchor('https://evil.example/x')}</p>`],
    ['a script link', `<p>${SENTENCE} ${anchor('javascript:alert(1)')}</p>`],
    ['only the link text', `<p>${anchor()}</p>`],
  ])('leaves a post with %s unchanged', (_name, inner) => {
    expect(splitLiveVersion(md(inner))).toEqual({ html: md(inner), liveUrl: null })
  })

  it('has nothing to do without text', () => {
    expect(splitLiveVersion(null)).toEqual({ html: null, liveUrl: null })
  })
})

describe('mapPost with a live version', () => {
  const raw = sample('Link', (v) => v.is_self === true && !v.removed_by_category)
  const selftext_html = md(`<p>Score</p>\n<p>${SENTENCE} ${anchor()}</p>`)

  it('gives the address and a body without the sentence', () => {
    const view = mapPost(Link.parse({ ...raw, selftext_html }))
    expect(view.liveUrl).toBe(URL_)
    expect(view.body).toContain('<p>Score</p>')
    expect(view.body).not.toContain('Click here')
  })

  it('has no body left when the sentence was all of it', () => {
    const only = md(`<p>${SENTENCE} ${anchor()}</p>`)
    expect(mapPost(Link.parse({ ...raw, selftext_html: only })).body).toBeNull()
  })

  it('has none on a removed post', () => {
    const view = mapPost(Link.parse({ ...raw, selftext_html, removed_by_category: 'moderator' }))
    expect(view.liveUrl).toBeNull()
  })
})
