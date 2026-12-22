import { describe, expect, it } from 'vitest'

import {
  clipFor,
  iframeUrl,
  storyFailure,
  parseStoryShots,
  shotsFor,
  storybookUrl,
  suggestIds,
} from '@/tools/lib/cli'

describe('parseStoryShots', () => {
  it('reads ids, the output folder and the port', () => {
    expect(parseStoryShots(['a--b', 'c--d'])).toEqual({
      ids: ['a--b', 'c--d'],
      out: undefined,
      port: 6006,
    })
    expect(parseStoryShots(['a--b', '--out', 'x', '--port=6010'])).toEqual({
      ids: ['a--b'],
      out: 'x',
      port: 6010,
    })
  })

  it('takes the port from the environment, and a flag wins', () => {
    expect(parseStoryShots(['a--b'], { STORYBOOK_PORT: '6008' }).port).toBe(6008)
    expect(parseStoryShots(['a--b', '--port', '6009'], { STORYBOOK_PORT: '6008' }).port).toBe(6009)
  })

  it('rejects no ids, unknown options, an empty folder and a bad port', () => {
    expect(() => parseStoryShots([])).toThrow(/Usage/)
    expect(() => parseStoryShots(['a--b', '--wide'])).toThrow(/Unknown option --wide/)
    expect(() => parseStoryShots(['a--b', '--out'])).toThrow(/--out needs/)
    expect(() => parseStoryShots(['a--b', '--port', 'x'])).toThrow(/port/)
  })
})

describe('storyFailure', () => {
  it('is undefined for a story that finished well', () => {
    expect(
      storyFailure([{ name: 'storyFinished', payload: { status: 'success' } }]),
    ).toBeUndefined()
  })

  it('is a failure when the story never reported finishing', () => {
    expect(storyFailure([])).toMatch(/never reported/)
    expect(storyFailure([{ name: 'storyFinished', payload: { status: 'warn' } }])).toMatch(/failed/)
  })

  it('reports a thrown error, accessibility violations, or a plain failure', () => {
    const finished = (payload: object) => ({
      name: 'storyFinished',
      payload: { status: 'error', ...payload },
    })
    expect(
      storyFailure([
        { name: 'playFunctionThrewException', payload: { message: 'expected 1 to be 2' } },
        finished({}),
      ]),
    ).toBe('expected 1 to be 2')
    expect(storyFailure([finished({ violations: ['label', 'region'] })])).toBe(
      'accessibility: label, region',
    )
    expect(storyFailure([finished({})])).toMatch(/failed/)
    expect(storyFailure([{ name: 'storyErrored', payload: {} }])).toMatch(/threw/)
  })
})

describe('output helpers', () => {
  it('names the four pictures of a story', () => {
    expect(shotsFor('g--c').map((shot) => [shot.file, shot.width, shot.scale])).toEqual([
      ['g--c--phone-light.png', 390, 2],
      ['g--c--phone-dark.png', 390, 2],
      ['g--c--desktop-light.png', 1280, 1],
      ['g--c--desktop-dark.png', 1280, 1],
    ])
  })

  it('builds the Storybook addresses', () => {
    expect(storybookUrl(6007)).toBe('http://localhost:6007')
    expect(iframeUrl(6006, 'a--b', 'dark')).toBe(
      'http://localhost:6006/iframe.html?id=a--b&viewMode=story&globals=theme%3Adark',
    )
  })

  it('grows the clip by a margin and keeps it inside the page', () => {
    const page = { width: 390, height: 500 }
    expect(clipFor({ x: 20, y: 30.5, width: 100, height: 50 }, page)).toEqual({
      x: 4,
      y: 14,
      width: 132,
      height: 83,
    })
    expect(clipFor({ x: 4, y: 4, width: 400, height: 600 }, page)).toEqual({
      x: 0,
      y: 0,
      width: 390,
      height: 500,
    })
  })

  it('suggests ids from the same component', () => {
    const known = ['gallery--a', 'gallery--b', 'button--a', 'icon-gallery--x']
    expect(suggestIds('gallery--nope', known)).toEqual(['gallery--a', 'gallery--b'])
    expect(suggestIds('gal--nope', known, 1)).toEqual(['gallery--a'])
    expect(suggestIds('zzz--nope', known)).toEqual([])
  })
})
