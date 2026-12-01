import { describe, expect, it } from 'vitest'

import { commentMarkdown, postMarkdown } from '@/lib/markdown-copy'
import { Comment } from '@/lib/reddit/schemas/comment'
import { Link } from '@/lib/reddit/schemas/link'
import { sample, type Sample } from '@/tests/helpers/fixtures'

const comment = (edit: (value: Sample) => void = () => {}) => {
  const value = sample('Comment', (v) => v.id === 'pbluwiq')
  edit(value)
  return Comment.parse(value)
}

const post = (predicate: (value: Sample) => boolean, edit: (value: Sample) => void = () => {}) => {
  const value = sample('Link', predicate)
  edit(value)
  return Link.parse(value)
}

const textPost = () =>
  post(
    (v) => v.is_self === true && !v.removed_by_category && Boolean(v.selftext),
    (v) => {
      v.selftext = 'Line one\n\n**bold** and &gt;!spoiler!&lt;'
      v.hide_score = false
    },
  )

describe('commentMarkdown', () => {
  it('writes a header, a blank line, then the raw body', () => {
    const c = comment()
    const p = post((v) => v.id === '1wobl0m')
    const lines = commentMarkdown(c, p).split('\n')

    expect(lines[0]).toBe(
      `Comment by u/${c.author} on "${p.title}" in r/${c.subreddit} · ${new Date(c.created_utc * 1000).toISOString()} · ${c.score} points`,
    )
    expect(lines[1]).toBe(`<https://www.reddit.com${c.permalink}>`)
    expect(lines[2]).toBe('')
    expect(lines.slice(3).join('\n')).toBe(c.body)
  })

  it('names a deleted account without a u/ handle', () => {
    const text = commentMarkdown(
      comment((v) => {
        v.author = '[deleted]'
      }),
      textPost(),
    )
    expect(text).toMatch(/^Comment by a deleted account on /)
  })

  it('drops a hidden score and singularizes one point', () => {
    const hidden = commentMarkdown(
      comment((v) => {
        v.score_hidden = true
      }),
      textPost(),
    )
    expect(hidden.split('\n')[0]).not.toContain('point')
    expect(hidden.split('\n')[0]).toMatch(/Z$/)

    const one = commentMarkdown(
      comment((v) => {
        v.score = 1
        v.score_hidden = false
      }),
      textPost(),
    )
    expect(one.split('\n')[0]).toMatch(/ · 1 point$/)
  })

  it('falls back to a path built from the post when the permalink is not a path', () => {
    const p = textPost()
    const text = commentMarkdown(
      comment((v) => {
        v.permalink = 'nonsense'
      }),
      p,
    )
    expect(text.split('\n')[1]).toBe(
      `<https://www.reddit.com/r/${comment().subreddit}/comments/${p.id}>`,
    )
  })
})

describe('postMarkdown', () => {
  it('writes the title, a header, and the self text', () => {
    const p = textPost()
    expect(postMarkdown(p)).toBe(
      [
        `# ${p.title}`,
        '',
        `Post by u/${p.author} in r/${p.subreddit} · ${new Date(p.created_utc * 1000).toISOString()} · ${p.score} points`,
        `<https://www.reddit.com${p.permalink}>`,
        '',
        'Line one\n\n**bold** and &gt;!spoiler!&lt;',
      ].join('\n'),
    )
  })

  it('links a non-self post to its destination, escaping brackets in the title', () => {
    const p = post(
      (v) => v.post_hint === 'link',
      (v) => {
        v.title = 'A [bracketed] title\\'
        v.url_overridden_by_dest = 'https://example.com/a b(c)'
      },
    )
    expect(postMarkdown(p).split('\n').at(-1)).toBe(
      '[A \\[bracketed\\] title\\\\](https://example.com/a%20b(c%29)',
    )
  })

  it('falls back to the post url without an override', () => {
    const p = post(
      (v) => v.post_hint === 'link',
      (v) => {
        delete v.url_overridden_by_dest
        v.url = 'https://example.com/x'
        v.title = 'Plain'
      },
    )
    expect(postMarkdown(p).split('\n').at(-1)).toBe('[Plain](https://example.com/x)')
  })

  it('links an image post to the image', () => {
    const p = post((v) => v.post_hint === 'image' && !v.selftext)
    expect(postMarkdown(p)).toMatch(/\n\n\[.*\]\(https:\/\/.+\)$/)
  })

  it('links a gallery post to the gallery', () => {
    const p = post((v) => v.is_gallery === true && !v.selftext)
    expect(postMarkdown(p)).toMatch(/\n\n\[.*\]\(https:\/\/.+\)$/)
  })

  it("copies the original's text for a crosspost of a text post", () => {
    const original = sample('Link', (v) => v.is_self === true && Boolean(v.selftext))
    original.selftext = 'Original words'
    const p = post(
      (v) => v.is_self === false && v.id !== original.id,
      (v) => {
        v.selftext = ''
        v.selftext_html = null
        v.crosspost_parent_list = [original]
      },
    )
    expect(postMarkdown(p).split('\n').at(-1)).toBe('Original words')
  })

  it('names a deleted post author without a u/ handle', () => {
    const p = post(
      (v) => v.is_self === true && Boolean(v.selftext),
      (v) => {
        v.author = '[deleted]'
      },
    )
    expect(postMarkdown(p)).toContain('Post by a deleted account in r/')
  })

  it('drops a hidden score', () => {
    const p = post(
      (v) => v.is_self === true && Boolean(v.selftext),
      (v) => {
        v.hide_score = true
      },
    )
    expect(postMarkdown(p)).not.toContain('point')
  })

  it('writes the header only for a self post without text', () => {
    const p = post(
      (v) => v.is_self === true && Boolean(v.selftext),
      (v) => {
        v.selftext = '  '
        v.selftext_html = null
        v.hide_score = false
        v.score = 1
      },
    )
    const text = postMarkdown(p)
    expect(text.split('\n')).toHaveLength(4)
    expect(text.endsWith('>')).toBe(true)
    expect(text).toContain(' · 1 point\n')
  })

  it('falls back to a path built from the post when the permalink is not a path', () => {
    const p = textPost()
    p.permalink = 'nonsense'
    expect(postMarkdown(p)).toContain(`<https://www.reddit.com/r/${p.subreddit}/comments/${p.id}>`)
  })
})
