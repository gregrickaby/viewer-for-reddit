import { describe, expect, it } from 'vitest'

import {
  clipFor,
  componentNames,
  iframeUrl,
  storiesFor,
  storyFailure,
  testFilesFor,
  parseStoryShots,
  parseVerifyComponent,
  shotsFor,
  storybookUrl,
  suggestIds,
  tailLines,
} from '@/tools/lib/cli'

const stories = [
  'components/design/gallery.stories.tsx',
  'components/design/video-controls.stories.tsx',
  'components/design/video-controls-preview.stories.tsx',
]
const tests = [
  'tests/unit/design/gallery.test.tsx',
  'tests/unit/design/video-controls.test.tsx',
  'tests/unit/design/video-captions.test.tsx',
  'tests/unit/design/video-controls-keys.test.tsx',
]

describe('parseVerifyComponent', () => {
  it('reads the name and an optional repeat count', () => {
    expect(parseVerifyComponent(['gallery'])).toEqual({ name: 'gallery', repeat: 0 })
    expect(parseVerifyComponent(['gallery', '--repeat', '3'])).toEqual({
      name: 'gallery',
      repeat: 3,
    })
    expect(parseVerifyComponent(['--repeat=2', 'gallery']).repeat).toBe(2)
  })

  it('rejects a missing name, extra names, unknown options and bad counts', () => {
    expect(() => parseVerifyComponent([])).toThrow(/Usage/)
    expect(() => parseVerifyComponent(['a', 'b'])).toThrow(/Usage/)
    expect(() => parseVerifyComponent(['a', '--fast'])).toThrow(/Unknown option --fast/)
    expect(() => parseVerifyComponent(['a', '--repeat', '0'])).toThrow(/whole number/)
    expect(() => parseVerifyComponent(['a', '--repeat'])).toThrow(/whole number/)
  })
})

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

describe('component files', () => {
  it('lists every name once, sorted', () => {
    expect(componentNames(stories, tests)).toEqual([
      'gallery',
      'video-captions',
      'video-controls',
      'video-controls-keys',
      'video-controls-preview',
    ])
  })

  it('finds the unit tests of a name by prefix', () => {
    expect(testFilesFor('video-controls', tests)).toEqual([
      'tests/unit/design/video-controls.test.tsx',
      'tests/unit/design/video-controls-keys.test.tsx',
    ])
    expect(testFilesFor('nothing', tests)).toEqual([])
  })

  it('finds the tests that are not components too, such as those of a stylesheet', () => {
    const styles = ['tests/unit/design/ui/menu-panel-css.test.ts']
    expect(testFilesFor('menu-panel', styles)).toEqual(styles)
    expect(componentNames([], styles)).toEqual(['menu-panel-css'])
  })
})

describe('storiesFor', () => {
  const sources = {
    'components/design/vote.tsx': "import { Icon } from '@/components/design/icon'",
    'components/design/vote-post.stories.tsx':
      "import { VotePost } from '@/components/design/vote'",
    'components/design/vote-comment.stories.tsx': "import { VoteComment } from './vote'",
    'components/design/video-settings.tsx': '',
    'components/design/video-controls.tsx':
      "import { VideoSettings } from '@/components/design/video-settings'",
    'components/design/video-controls.stories.tsx':
      "import { VideoControls } from '@/components/design/video-controls'",
    'components/design/video-player.stories.tsx':
      "import { VideoControls } from '@/components/design/video-controls'",
    'components/design/gallery.stories.tsx': '',
    'components/design/video-controls-preview.stories.tsx': "from './video-controls-preview-x'",
  }

  it("takes a component's own stories file", () => {
    expect(storiesFor('gallery', sources)).toEqual(['components/design/gallery.stories.tsx'])
  })

  it('takes every story that imports the component', () => {
    expect(storiesFor('vote', sources)).toEqual([
      'components/design/vote-comment.stories.tsx',
      'components/design/vote-post.stories.tsx',
    ])
  })

  it("falls back to the stories of the files that import a component's part", () => {
    expect(storiesFor('video-settings', sources)).toEqual([
      'components/design/video-controls.stories.tsx',
      'components/design/video-player.stories.tsx',
    ])
  })

  it('follows imports through the helpers in story/', () => {
    const shared = {
      'components/design/gif-media.tsx': '',
      'components/design/story/kit.tsx': "import { GifMedia } from '@/components/design/gif-media'",
      'components/design/story/outer.tsx': "import { Cases } from '@/components/design/story/kit'",
      'components/design/card-types.stories.tsx':
        "import { Cases } from '@/components/design/story/kit'",
      'components/design/card-layout.stories.tsx': "import { Cases } from './story/outer'",
      'components/design/card-other.stories.tsx': '',
    }
    expect(storiesFor('gif-media', shared)).toEqual([
      'components/design/card-layout.stories.tsx',
      'components/design/card-types.stories.tsx',
    ])
  })

  it('finds nothing for a component no story reaches', () => {
    expect(storiesFor('nothing', sources)).toEqual([])
    expect(storiesFor('gallery-x', sources)).toEqual([])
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
  it('keeps the last lines', () => {
    const output = Array.from({ length: 50 }, (_, i) => `line ${i + 1}`).join('\n') + '\n'
    expect(tailLines(output).split('\n')).toHaveLength(40)
    expect(tailLines(output).endsWith('line 50')).toBe(true)
    expect(tailLines('a\nb', 5)).toBe('a\nb')
  })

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
