import { describe, expect, it } from 'vitest'

import { resolveRedditLink } from '@/lib/reddit/links'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'

describe('sanitizeRedditHtml: XSS', () => {
  it.each([
    ['<script>alert(1)</script><p>ok</p>', '<p>ok</p>'],
    ['<img src=x onerror=alert(1)>', null],
    ['<p onclick="alert(1)">hi</p>', '<p>hi</p>'],
    ['<p style="position:fixed">hi</p>', '<p>hi</p>'],
    ['<svg><script>alert(1)</script></svg>', null],
    ['<iframe src="https://evil.com"></iframe>', null],
    ['<object data="x"></object><embed src="x">', null],
    ['<form action="https://evil.com"><input></form>', null],
    ['<style>body{display:none}</style>', null],
  ])('strips %s', (input, expected) => {
    expect(sanitizeRedditHtml(input)).toBe(expected)
  })

  it.each([
    '<a href="javascript:alert(1)">x</a>',
    '<a href="JaVaScRiPt:alert(1)">x</a>',
    '<a href=" javascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<a href="data:text/html,<script>alert(1)</script>">x</a>',
    '<a href="vbscript:msgbox(1)">x</a>',
  ])('neutralizes dangerous href %s', (input) => {
    const out = sanitizeRedditHtml(input) ?? ''
    expect(out).not.toMatch(/javascript|vbscript|data:/i)
    expect(out).toContain('x')
  })
})

describe('sanitizeRedditHtml: Reddit markdown output', () => {
  it("unwraps Reddit's md wrapper and drops SC_OFF comments", () => {
    const html =
      '<!-- SC_OFF --><div class="md"><p>Hello <strong>world</strong></p></div><!-- SC_ON -->'
    expect(sanitizeRedditHtml(html)).toBe('<p>Hello <strong>world</strong></p>')
  })

  it('keeps tables with alignment only from the allowlist', () => {
    const html =
      '<table><thead><tr><th align="center">a</th></tr></thead><tbody><tr><td align="evil">b</td></tr></tbody></table>'
    expect(sanitizeRedditHtml(html)).toContain(
      '<table><thead><tr><th align="center">a</th></tr></thead><tbody><tr><td>b</td></tr></tbody></table>',
    )
  })

  it('keeps code, quotes, lists, superscript and strikethrough', () => {
    const html =
      '<pre tabindex="0"><code>const x = 1</code></pre><blockquote><p>q</p></blockquote><ol start="3"><li>a</li></ol><p><sup>up</sup> <del>gone</del></p>'
    expect(sanitizeRedditHtml(html.replace(' tabindex="0"', ''))).toBe(html)
  })

  it('makes spoilers a checkbox inside a labelled bar', () => {
    expect(sanitizeRedditHtml('<p><span class="md-spoiler-text">Snape</span></p>')).toBe(
      '<p><label data-spoiler=""><input aria-label="Show spoiler" autocomplete="off" type="checkbox"><span>Snape</span></label></p>',
    )
  })

  it('keeps a link inside a spoiler and handles two spoilers', () => {
    const out = sanitizeRedditHtml(
      '<p><span class="md-spoiler-text">a <a href="/r/x">r/x</a></span> <span class="md-spoiler-text">b</span></p>',
    )!
    expect(out.match(/<label data-spoiler="">/g)).toHaveLength(2)
    expect(out.match(/<\/label>/g)).toHaveLength(2)
    expect(out).toContain('<a href="/r/x">r/x</a></span></label>')
  })

  it('never lets Reddit supply a label, input or its attributes', () => {
    const out = sanitizeRedditHtml(
      '<p><label data-spoiler="" onclick="x()"><input type="checkbox" checked name="n">t</label><span class="md-spoiler-text" tabindex="5" role="link" aria-label="x" onclick="y()">s</span></p>',
    )!
    expect(out.match(/<input/g)).toHaveLength(1)
    expect(out).not.toMatch(/checked|name=|onclick|tabindex|role=/)
    expect(out).toContain('aria-label="Show spoiler"')
    expect(out).not.toContain('aria-label="x"')
  })

  it('makes code blocks keyboard scrollable, whatever Reddit sends', () => {
    expect(sanitizeRedditHtml('<pre><code>a</code></pre>')).toBe(
      '<pre tabindex="0"><code>a</code></pre>',
    )
    expect(sanitizeRedditHtml('<pre tabindex="-1" class="x" onclick="y()">a</pre>')).toBe(
      '<pre tabindex="0">a</pre>',
    )
  })

  it('puts each table in a keyboard scrollable, named region', () => {
    const table =
      '<table><thead><tr><th align="left">Item</th><th>Price</th></tr></thead><tbody><tr><td>Bark</td><td>$9</td></tr></tbody></table>'
    expect(sanitizeRedditHtml(table)).toBe(
      `<div data-table-scroll="" role="region" tabindex="0" aria-label="Table: Item, Price">${table}</div>`,
    )
  })

  it('names a table with no header text just Table, and escapes the name', () => {
    expect(sanitizeRedditHtml('<table><tbody><tr><td></td></tr></tbody></table>')).toContain(
      'aria-label="Table"',
    )
    const quoted = sanitizeRedditHtml('<table><tr><th>say "hi" &amp; <b>go</b></th></tr></table>')!
    expect(quoted).toContain('aria-label="Table: say &quot;hi&quot; &amp; go"')
  })

  it('keeps a spoilered header cell out of the table name', () => {
    const out = sanitizeRedditHtml(
      '<table><tr><th><span class="md-spoiler-text">secret</span></th><th>b</th></tr></table>',
    )!
    expect(out).toContain('aria-label="Table: spoiler, b"')
    expect(out).toContain('<span>secret</span>')
  })

  it('keeps text after a nested spoiler out of the table name', () => {
    const out = sanitizeRedditHtml(
      '<table><tr><th><span class="md-spoiler-text">a <span class="md-spoiler-text">b</span> tail</span></th><th>c</th></tr></table>',
    )!
    expect(out).toContain('aria-label="Table: spoiler, c"')
  })

  it('names a table from its own first row, not a nested one, and cuts long names at a word', () => {
    const nested = sanitizeRedditHtml(
      '<table><tr><td><table><tr><th>inner</th></tr></table></td><td>outer</td></tr></table>',
    )!
    expect(nested).toContain('aria-label="Table: outer"')
    const long = sanitizeRedditHtml(`<table><tr><th>${'word '.repeat(30)}</th></tr></table>`)!
    expect(long).toMatch(/aria-label="Table: (word )*word\.\.\."/)
    const entity = sanitizeRedditHtml(
      `<table><tr><th>${'a'.repeat(78)}&amp;&amp;</th></tr></table>`,
    )!
    expect(entity).not.toMatch(/&a?m?p?\.\.\./)
  })

  it('wraps only the outer one of nested tables, and every separate table', () => {
    const nested = sanitizeRedditHtml(
      '<table><tr><td><table><tr><td>in</td></tr></table></td></tr></table>',
    )!
    expect(nested.match(/data-table-scroll/g)).toHaveLength(1)
    const two = sanitizeRedditHtml(
      '<table><tr><td>a</td></tr></table><p>x</p><table><tr><td>b</td></tr></table>',
    )!
    expect(two.match(/data-table-scroll/g)).toHaveLength(2)
  })

  it('adds no role, tabindex or aria-label that Reddit supplied', () => {
    const out = sanitizeRedditHtml(
      '<p role="button" tabindex="0" aria-label="x" data-table-scroll="">a</p><div role="region" tabindex="0" data-table-scroll="">b</div><table role="x" tabindex="0" aria-label="y"><tr><td>c</td></tr></table>',
    )!
    expect(out).not.toMatch(/<p[^>]*(role|tabindex|aria-label|data-)/)
    expect(out.match(/tabindex="0"/g)).toHaveLength(1)
    expect(out.match(/role="/g)).toHaveLength(1)
    expect(out).not.toContain('aria-label="y"')
    expect(out).not.toMatch(/<table[^>]*(role|tabindex|aria-label)/)
  })

  it('turns links without an href or with an unsafe one into plain text', () => {
    expect(sanitizeRedditHtml('<a>anchor</a>')).toBe('<span>anchor</span>')
    expect(sanitizeRedditHtml('<a href="http://[bad">bad</a>')).toBe('<span>bad</span>')
  })

  it('strips classes from other spans', () => {
    expect(sanitizeRedditHtml('<span class="evil md-spoiler-text-x">t</span>')).toBe(
      '<span>t</span>',
    )
  })

  it('returns null for empty output', () => {
    expect(sanitizeRedditHtml('')).toBeNull()
    expect(sanitizeRedditHtml(null)).toBeNull()
    expect(sanitizeRedditHtml('<!-- SC_OFF --><div class="md"></div>')).toBeNull()
  })
})

describe('sanitizeRedditHtml: links', () => {
  it('rewrites Reddit links to internal routes', () => {
    expect(sanitizeRedditHtml('<a href="/r/nextjs">r/nextjs</a>')).toBe(
      '<a href="/r/nextjs">r/nextjs</a>',
    )
    expect(sanitizeRedditHtml('<a href="/u/spez">u/spez</a>')).toBe(
      '<a href="/user/spez">u/spez</a>',
    )
  })

  it('opens external links safely in a new tab', () => {
    expect(sanitizeRedditHtml('<a href="https://example.com/a?b=1">e</a>')).toBe(
      '<a href="https://example.com/a?b=1" target="_blank" rel="noopener noreferrer nofollow ugc">e</a>',
    )
  })
})

describe('resolveRedditLink', () => {
  it.each([
    ['/r/pics', '/r/pics'],
    ['https://www.reddit.com/r/pics/', '/r/pics'],
    ['https://old.reddit.com/r/pics/comments/abc123/a_title/', '/r/pics/comments/abc123/a_title'],
    [
      'https://www.reddit.com/r/pics/comments/abc123/a_title/def456/?context=3',
      '/r/pics/comments/abc123/a_title/def456?context=3',
    ],
    ['https://np.reddit.com/u/spez', '/user/spez'],
    ['/user/spez/m/news', '/user/spez/m/news'],
    ['https://www.reddit.com/r/nfl/search/?q=draft', '/r/nfl/search?q=draft'],
    ['https://www.reddit.com/live/1HNBHSGIY1DHH/', '/live/1hnbhsgiy1dhh'],
  ])('internalizes %s', (input, expected) => {
    expect(resolveRedditLink(input)).toEqual({ href: expected, internal: true })
  })

  it.each([
    ['/r/pics/wiki/index', 'https://www.reddit.com/r/pics/wiki/index'],
    ['http://old.reddit.com/message/compose', 'https://www.reddit.com/message/compose'],
    ['https://redd.it/abc123', 'https://redd.it/abc123'],
    ['/live/short', 'https://www.reddit.com/live/short'],
    ['https://example.com', 'https://example.com/'],
  ])('keeps %s external', (input, expected) => {
    expect(resolveRedditLink(input)).toEqual({ href: expected, internal: false })
  })

  it('does not treat look-alike hosts as Reddit', () => {
    expect(resolveRedditLink('https://reddit.com.evil.com/r/pics')).toEqual({
      href: 'https://reddit.com.evil.com/r/pics',
      internal: false,
    })
  })

  it('keeps mailto links external', () => {
    expect(resolveRedditLink('mailto:mod@example.com')).toEqual({
      href: 'mailto:mod@example.com',
      internal: false,
    })
  })

  it('rejects unparseable URLs', () => {
    expect(resolveRedditLink('http://[bad')).toBeNull()
  })

  it('rejects non-web schemes', () => {
    expect(resolveRedditLink('javascript:alert(1)')).toBeNull()
    expect(resolveRedditLink('ftp://example.com')).toBeNull()
  })
})

describe("sanitizeRedditHtml: the site's own API", () => {
  it.each([
    'https://localhost:3000/api/auth/signout',
    'http://LOCALHOST:3000/api/auth/signout',
    '//localhost:3000/api/auth/signout',
    'https://www.localhost./API/auth/signout',
    'https://localhost:3000/%61pi/auth/signout',
    'https://localhost:3000/api%2Fauth%2Fsignout',
    'https://localhost:3000/%2561pi/auth/signout',
    'https://localhost:3000//api/auth/signout',
    'https:\\\\localhost:3000\\api\\auth\\signout',
    '/api/auth/signout',
  ])('shows the text of a link to %s, without the link', (href) => {
    expect(sanitizeRedditHtml(`<p><a href="${href}">here</a></p>`)).toBe('<p><span>here</span></p>')
  })

  it.each(['https://localhost:3000/about', 'https://example.org/api/auth/signout'])(
    'still links %s',
    (href) => {
      expect(sanitizeRedditHtml(`<a href="${href}">here</a>`)).toContain('<a href=')
    },
  )
})
