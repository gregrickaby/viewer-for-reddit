import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { GET } from '@/app/api/card/[id]/route'
import { clearProcessMaps } from '@/lib/reddit/process-map'

/*
 * The card route with the real image library, which draws crossed boxes for a character it has
 * no font for instead of failing. Google Fonts is faked, so nothing leaves the machine.
 */

const mocks = vi.hoisted(() => ({ getLinkCard: vi.fn(), warn: vi.fn() }))

vi.mock('@/lib/reddit/link-card', () => ({ getLinkCard: mocks.getLinkCard }))
vi.mock('@/lib/logger', () => ({ logger: { warn: mocks.warn } }))

const japanese = await readFile(join(process.cwd(), 'tests/fixtures/fonts/noto-sans-jp-tokyo.ttf'))
/** A real font with no glyph for Japanese. */
const latinFont = await readFile(join(process.cwd(), 'assets/fonts/RedditSans-Bold.ttf'))
const FONT_URL = 'https://fonts.gstatic.com/l/font?kit=abc'

const css = (url: string) => new Response(`@font-face { src: url(${url}) format('truetype'); }`)

const realFetch = globalThis.fetch

/** Answers every web request with `answer`. The library reads its own files with `fetch` too. */
function web(answer: (url: string, signal?: AbortSignal | null) => Promise<Response>) {
  const fetchMock = vi.fn((input: string | URL, _init?: RequestInit) =>
    String(input).startsWith('http') ? answer(String(input), _init?.signal) : realFetch(input),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** Google Fonts, serving `font` for every family. */
function google(font: Buffer = japanese, url = FONT_URL) {
  return web(async (input) =>
    input.startsWith('https://fonts.googleapis.com/')
      ? css(url)
      : new Response(new Uint8Array(font)),
  )
}

const requested = (fetchMock: ReturnType<typeof web>) =>
  fetchMock.mock.calls.map(([input]) => String(input)).filter((url) => url.startsWith('http'))

async function card(title: string, communityIcon: string | null = null) {
  clearProcessMaps('card-pictures')
  mocks.getLinkCard.mockResolvedValue({
    title,
    community: 'pics',
    score: 1,
    numComments: 2,
    isVideo: false,
    picture: null,
    communityIcon,
  })
  const response = await GET(new NextRequest('https://localhost:3000/api/card/abc?shape=wide'), {
    params: Promise.resolve({ id: 'abc' }),
  })
  return {
    status: response.status,
    seconds: Number(response.headers.get('cache-control')!.split('max-age=')[1]),
    png: Buffer.from(await response.arrayBuffer()),
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  mocks.warn.mockReset()
})

describe('a title the image library has no font for', () => {
  it('is drawn with the font this server downloads from Google Fonts', async () => {
    const fetchMock = google()
    const drawn = await card('東京 2024')
    expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
    const [sheet, font, ...more] = requested(fetchMock)
    expect(sheet).toBe(
      `https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@700&text=${encodeURIComponent('東京')}`,
    )
    expect(font).toBe(FONT_URL)
    // The library found every glyph, so it asked for nothing itself.
    expect(more).toEqual([])
    for (const [input, init] of fetchMock.mock.calls) {
      if (String(input).startsWith('http')) expect(init?.redirect).toBe('error')
    }
    expect(drawn.png).not.toEqual((await card(' 2024')).png)
  }, 30_000)

  it.each<[string, () => unknown]>([
    ['is down', () => web(async () => Promise.reject(new TypeError()))],
    ['refuses', () => web(async () => new Response('no', { status: 400 }))],
    ['names another host', () => google(japanese, 'https://evil.example/font.ttf')],
    ['sends what is not a font', () => google(Buffer.from('<html>'))],
    ['sends over 2 MiB', () => google(Buffer.alloc(2 * 1024 * 1024 + 1))],
  ])(
    'leaves those characters out for a minute when Google Fonts %s',
    async (_, fail) => {
      fail()
      const drawn = await card('東京 2024')
      expect(drawn).toMatchObject({ status: 200, seconds: 60 })
      expect(drawn.png).toEqual((await card(' 2024')).png)
      expect(mocks.warn).toHaveBeenCalledWith('[card] font download failed', {
        family: 'Noto Sans SC',
      })
    },
    30_000,
  )

  it('is drawn as its Latin text for a minute when the library cannot read the font', async () => {
    const broken = Buffer.from(japanese)
    broken.write('xxxx', broken.indexOf('head'), 'latin1')
    google(broken)
    const drawn = await card('東京 2024')
    expect(drawn).toMatchObject({ status: 200, seconds: 60 })
    expect(drawn.png).toEqual((await card(' 2024')).png)
  }, 30_000)

  it('is the general card for a minute when nothing is left and Google Fonts is down', async () => {
    web(async () => Promise.reject(new TypeError()))
    expect(await card('東京')).toMatchObject({ status: 307, seconds: 60 })
  })

  it('leaves out characters the downloaded font lacks, and keeps that 30 minutes', async () => {
    google(latinFont)
    const drawn = await card('東京 2024')
    expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
    expect(drawn.png).toEqual((await card(' 2024')).png)
  }, 30_000)

  // Google Fonts refuses the file of a font cut to characters its family has none of.
  it('keeps that 30 minutes when the family has none of the characters', async () => {
    web(async (url) =>
      url.startsWith('https://fonts.googleapis.com/')
        ? css(FONT_URL)
        : new Response('', { status: 400 }),
    )
    const drawn = await card('東京 2024')
    expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
    expect(mocks.warn).not.toHaveBeenCalled()
  }, 30_000)

  it.each([
    ['Arabic', 'القاهرة'],
    ['Hebrew', 'ירושלים'],
    ['Devanagari', 'हिन्दी'],
    ['Thai', 'ที่นี่'],
    ['Gujarati', 'ગુજરાતી'],
    ['Khmer', 'ភាសាខ្មែរ'],
    ['Bengali', 'বাংলা'],
    ['Tamil', 'தமிழ்'],
    ['Telugu', 'తెలుగు'],
    ['Kannada', 'ಕನ್ನಡ'],
    ['Malayalam', 'മലയാളം'],
    ['Ethiopic', 'አማርኛ'],
  ])(
    'leaves out %s, which would be drawn wrong, without asking for a font',
    async (_, text) => {
      const fetchMock = google()
      expect(await card(text)).toMatchObject({ status: 307, seconds: 1800 })
      const drawn = await card(`${text} 2024`)
      expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
      expect(drawn.png).toEqual((await card(' 2024')).png)
      expect(requested(fetchMock)).toEqual([])
    },
    30_000,
  )

  it.each<[string, string, string[]]>([
    ['Korean', '서울', ['Noto Sans KR']],
    ['Chinese', '北京', ['Noto Sans SC']],
    ['Japanese', 'の夜', ['Noto Sans JP', 'Noto Sans SC']],
    ['Russian', 'Москва', ['Noto Sans']],
    ['Georgian', 'საქართველო', ['Noto Sans Georgian']],
    ['Japanese and Korean together', 'の 서울', ['Noto Sans JP', 'Noto Sans KR']],
    ['Armenian', 'Հայաստան', ['Noto Sans Armenian']],
    [
      'a symbol',
      '\u2318',
      ['Noto Sans', 'Noto Sans Symbols', 'Noto Sans Symbols 2', 'Noto Sans Math'],
    ],
  ])(
    'asks for the font that draws %s',
    async (_, text, families) => {
      const fetchMock = google(latinFont)
      await card(`${text} 2024`)
      const asked = requested(fetchMock)
        .filter((url) => url.startsWith('https://fonts.googleapis.com/'))
        .map((url) => new URL(url).searchParams.get('family')!.split(':')[0])
      expect(asked).toEqual(families)
    },
    30_000,
  )

  it('asks for nothing when the title is Latin', async () => {
    const fetchMock = google()
    expect(await card('Caf\u0065\u0301 “quoted” 2024…')).toMatchObject({ status: 200 })
    expect(requested(fetchMock)).toEqual([])
  })
})

const emojiUrl = (code: string) =>
  `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${code}.svg`
const svg = () =>
  new Response(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><circle cx="18" cy="18" r="18"/></svg>',
  )

/** Google Fonts as above, and jsDelivr answering each emoji with `emoji`. */
function emojiHost(emoji: (url: string) => Response | Promise<Response>) {
  return web(async (url) => {
    if (url.startsWith('https://cdn.jsdelivr.net/')) return emoji(url)
    if (url.startsWith('https://fonts.googleapis.com/')) return css(FONT_URL)
    return new Response(new Uint8Array(japanese))
  })
}

const emojiRequests = (fetchMock: ReturnType<typeof web>) =>
  requested(fetchMock).filter((url) => url.startsWith('https://cdn.jsdelivr.net/'))

// The library keeps each emoji it downloads, so every test uses its own.
describe('an emoji in a title', () => {
  it.each([
    ['a heart', '\u2764\uFE0F', '2764'],
    ['a joined sequence', '\u{1F469}\u200D\u{1F680}', '1f469-200d-1f680'],
    ['a flag', '\u{1F1EF}\u{1F1F5}', '1f1ef-1f1f5'],
  ])(
    'is checked at the address the library then downloads: %s',
    async (_, emoji, code) => {
      const fetchMock = emojiHost(svg)
      expect(await card(`A ${emoji} B`)).toMatchObject({ status: 200, seconds: 1800 })
      expect(emojiRequests(fetchMock)).toEqual([emojiUrl(code), emojiUrl(code)])
      expect(fetchMock.mock.calls.find(([url]) => url === emojiUrl(code))![1]?.redirect).toBe(
        'error',
      )
    },
    30_000,
  )

  it.each([
    [404, 1800, '\u{1FA77}', '1fa77'],
    [429, 60, '\u{1F98A}', '1f98a'],
    [500, 60, '\u{1F989}', '1f989'],
  ])(
    'is left out when jsDelivr answers %i, and the card is kept %i seconds',
    async (status, seconds, emoji, code) => {
      const fetchMock = emojiHost(() => new Response('Not found', { status }))
      const drawn = await card(`A ${emoji} ${emoji} B`)
      expect(drawn).toMatchObject({ status: 200, seconds })
      // Asked once, and never by the library, which would draw the answer as the picture.
      expect(emojiRequests(fetchMock)).toEqual([emojiUrl(code)])
      expect(drawn.png).toEqual((await card('A   B')).png)
    },
    30_000,
  )

  it('is drawn as its letters when it is two flag letters that make no flag', async () => {
    const none = [emojiUrl('1f1ed-1f1ea'), emojiUrl('1f1f1-1f1f1')]
    emojiHost((url) => (none.includes(url) ? new Response('', { status: 404 }) : svg()))
    const flag = '\u{1F1EB}\u{1F1F7}'
    const drawn = await card(`\u{1F1ED}\u{1F1EA}\u{1F1F1}\u{1F1F1}\u{1F1F4} world ${flag}`)
    expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
    expect(drawn.png).toEqual((await card(`HELLO world ${flag}`)).png)
  }, 30_000)

  it('is left out past the 20 checked, also when it is a flag', async () => {
    emojiHost(svg)
    const checked = Array.from({ length: 20 }, (_, i) => String.fromCodePoint(0x1f400 + i)).join('')
    const drawn = await card(`${checked} \u{1F1F5}\u{1F1F1}`)
    expect(drawn.png).toEqual((await card(`${checked} `)).png)
  }, 30_000)

  it('is the general card when it is all there is and jsDelivr lacks it', async () => {
    emojiHost(() => new Response('', { status: 404 }))
    expect(await card('\u{1FA75}')).toMatchObject({ status: 307, seconds: 1800 })
  })

  it('is one of at most 20 checked', async () => {
    const fetchMock = emojiHost(() => new Response('', { status: 404 }))
    const many = Array.from({ length: 25 }, (_, index) => String.fromCodePoint(0x1f400 + index))
    expect(await card(`A ${many.join('')}`)).toMatchObject({ status: 200, seconds: 1800 })
    expect(emojiRequests(fetchMock)).toHaveLength(20)
  }, 30_000)

  it('is all that goes when the drawing fails on it, and the Japanese stays', async () => {
    let asked = 0
    emojiHost(() => (asked++ ? Promise.reject(new TypeError()) : svg()))
    const drawn = await card('東京 \u{1F42C} 2024')
    expect(drawn).toMatchObject({ status: 200, seconds: 60 })
    expect(drawn.png).toEqual((await card('東京  2024')).png)
  }, 30_000)
})

describe('a character the image library draws wrong', () => {
  it.each([
    [
      'lone flag letters',
      '\u{1F1ED} \u{1F1EA} \u{1F1F1} \u{1F1F1} \u{1F1F4} world',
      'H E L L O world',
    ],
    ['flag letters kept apart by zero-width spaces', '\u{1F1ED}\u200B\u{1F1EE} there', 'HI there'],
    ['marks with no composed letter', 'x\u0302 and n\u0308 and', 'x and n and'],
  ])(
    'is drawn as its plain letter: %s',
    async (_, title, plain) => {
      const fetchMock = emojiHost(svg)
      const drawn = await card(title)
      expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
      expect(requested(fetchMock)).toEqual([])
      expect(drawn.png).toEqual((await card(plain)).png)
    },
    30_000,
  )

  it('leaves a real flag a flag beside a lone letter', async () => {
    const fetchMock = emojiHost(svg)
    const drawn = await card('\u{1F1FA} vs \u{1F1FA}\u{1F1F8} today')
    expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
    expect(emojiRequests(fetchMock)).toEqual([emojiUrl('1f1fa-1f1f8'), emojiUrl('1f1fa-1f1f8')])
    expect(drawn.png).toEqual((await card('U vs \u{1F1FA}\u{1F1F8} today')).png)
  }, 30_000)

  it('keeps the marks that compose with their letter, however they are written', async () => {
    const fetchMock = emojiHost(svg)
    const marked = 'Vi\u1EC7t \u0451 \u304C'
    const drawn = await card(marked.normalize('NFD'))
    expect(drawn.png).toEqual((await card(marked)).png)
    expect(drawn.png).not.toEqual((await card('Viet')).png)
    // Asked for composed, so the letters kept their marks.
    for (const letter of ['\u0451', '\u304C']) {
      expect(requested(fetchMock).join()).toContain(encodeURIComponent(letter))
    }
  }, 30_000)
})

describe("a card's downloads", () => {
  /** `response` after `ms`, unless the caller stops waiting first, as `fetch` does. */
  const after = (ms: number, response: Response, signal?: AbortSignal | null) =>
    new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(response), ms)
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(signal.reason)
      })
    })

  it('share 3 seconds for the fonts, however many are asked for', async () => {
    // Two rounds: the Japanese font lacks the characters, then the Chinese one is asked for.
    web((url, signal) =>
      after(
        1100,
        url.startsWith('https://fonts.googleapis.com/')
          ? css(FONT_URL)
          : new Response(new Uint8Array(latinFont)),
        signal,
      ),
    )
    const started = performance.now()
    expect(await card('の東 2024')).toMatchObject({ status: 200, seconds: 60 })
    expect(performance.now() - started).toBeLessThan(4000)
  }, 30_000)

  it('gives up on them when they never answer', async () => {
    web((_, signal) => after(60_000, new Response(), signal))
    expect(await card('東京 2024')).toMatchObject({ status: 200, seconds: 60 })
  }, 30_000)

  it('ask for the fonts without waiting for the community icon', async () => {
    const asked = Promise.withResolvers<void>()
    web(async (url) => {
      if (url.startsWith('https://styles.redditmedia.com/')) {
        await asked.promise
        return new Response(new Uint8Array(await readFile(join(process.cwd(), 'app/icon.png'))))
      }
      asked.resolve()
      return url === FONT_URL ? new Response(new Uint8Array(japanese)) : css(FONT_URL)
    })
    const drawn = await card('東京 2024', 'https://styles.redditmedia.com/icon.png')
    expect(drawn).toMatchObject({ status: 200, seconds: 1800 })
  }, 30_000)
})
