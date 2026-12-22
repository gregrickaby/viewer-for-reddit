/*
 * Pure helpers shared by `tools/verify-component.ts`, `tools/verify-design.ts` and
 * `tools/story-shots.ts`: argument parsing, which files belong to a design component, the
 * Storybook address, screenshot names and clips, and the tail of a failed step's output.
 */

const STORY_SUFFIX = '.stories.tsx'
const TEST_SUFFIX = /\.test\.tsx?$/

export interface VerifyComponentArgs {
  name: string
  repeat: number
}

export interface StoryShotsArgs {
  ids: string[]
  out: string | undefined
  port: number
}

/** Reads the value of `--flag value` or `--flag=value`, and the arguments that are left. */
function takeFlag(args: string[], flag: string): { value: string | undefined; rest: string[] } {
  const rest: string[] = []
  let value: string | undefined
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string
    if (arg === flag) {
      value = args[++i] ?? ''
    } else if (arg.startsWith(`${flag}=`)) {
      value = arg.slice(flag.length + 1)
    } else {
      rest.push(arg)
    }
  }
  return { value, rest }
}

function toCount(value: string, flag: string): number {
  if (!/^[1-9]\d*$/.test(value)) throw new Error(`${flag} needs a whole number of 1 or more`)
  return Number(value)
}

/** `<name> [--repeat N]` */
export function parseVerifyComponent(args: string[]): VerifyComponentArgs {
  const { value, rest } = takeFlag(args, '--repeat')
  const unknown = rest.find((arg) => arg.startsWith('-'))
  if (unknown) throw new Error(`Unknown option ${unknown}`)
  if (rest.length !== 1) throw new Error('Usage: npm run verify:component -- <name> [--repeat N]')
  return { name: rest[0] as string, repeat: value === undefined ? 0 : toCount(value, '--repeat') }
}

/** `<story-id>... [--out dir] [--port N]`; the port also comes from `STORYBOOK_PORT`. */
export function parseStoryShots(
  args: string[],
  env: Record<string, string | undefined> = {},
): StoryShotsArgs {
  const { value: out, rest: afterOut } = takeFlag(args, '--out')
  const { value: portFlag, rest: ids } = takeFlag(afterOut, '--port')
  const unknown = ids.find((arg) => arg.startsWith('-'))
  if (unknown) throw new Error(`Unknown option ${unknown}`)
  if (!ids.length) {
    throw new Error('Usage: npm run story:shots -- <story-id>... [--out dir] [--port N]')
  }
  if (out === '') throw new Error('--out needs a directory')
  const port = toCount(portFlag ?? env.STORYBOOK_PORT ?? '6006', 'The port')
  return { ids, out, port }
}

/** The names a design component can be verified by: its stories file and its unit tests. */
export function componentNames(storyFiles: string[], testFiles: string[]): string[] {
  const names = new Set<string>()
  for (const file of storyFiles) names.add(baseName(file, STORY_SUFFIX))
  for (const file of testFiles) names.add(baseName(file, TEST_SUFFIX))
  return [...names].sort()
}

/** The unit test files of a component: `<name>.test.ts(x)` and `<name>-*.test.ts(x)`. */
export function testFilesFor(name: string, testFiles: string[]): string[] {
  return testFiles.filter((file) => {
    const base = baseName(file, TEST_SUFFIX)
    return base === name || base.startsWith(`${name}-`)
  })
}

function baseName(file: string, suffix: string | RegExp): string {
  return (file.split('/').pop() as string).replace(suffix, '')
}

/** The last `count` lines of a step's output. */
export function tailLines(output: string, count = 40): string {
  return output.trimEnd().split('\n').slice(-count).join('\n')
}

export function storybookUrl(port: number): string {
  return `http://localhost:${port}`
}

export interface Shot {
  device: 'phone' | 'desktop'
  theme: 'light' | 'dark'
  width: number
  scale: number
  file: string
}

/** The four pictures of a story: phone and desktop, light and dark. */
export function shotsFor(id: string): Shot[] {
  return (['phone', 'desktop'] as const).flatMap((device) =>
    (['light', 'dark'] as const).map((theme) => ({
      device,
      theme,
      width: device === 'phone' ? 390 : 1280,
      scale: device === 'phone' ? 2 : 1,
      file: `${id}--${device}-${theme}.png`,
    })),
  )
}

export function iframeUrl(port: number, id: string, theme: string): string {
  const params = new URLSearchParams({ id, viewMode: 'story', globals: `theme:${theme}` })
  return `${storybookUrl(port)}/iframe.html?${params}`
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The content's box grown by `margin` and kept inside the page, rounded out to whole pixels. */
export function clipFor(box: Box, page: { width: number; height: number }, margin = 16): Box {
  const x = Math.max(0, Math.floor(box.x - margin))
  const y = Math.max(0, Math.floor(box.y - margin))
  const right = Math.min(page.width, Math.ceil(box.x + box.width + margin))
  const bottom = Math.min(page.height, Math.ceil(box.y + box.height + margin))
  return { x, y, width: right - x, height: bottom - y }
}

/** Story ids close to a mistyped one: those sharing its component (the text before `--`). */
export function suggestIds(id: string, known: string[], limit = 8): string[] {
  const group = id.split('--')[0] as string
  const same = known.filter((candidate) => candidate.startsWith(`${group}--`))
  return (same.length ? same : known.filter((candidate) => candidate.includes(group))).slice(
    0,
    limit,
  )
}

function moduleName(file: string): string {
  return (file.split('/').pop() as string).replace(/\.stories\.tsx$|\.tsx?$/, '')
}

function importsModule(source: string, name: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`from '(?:\\./|@/components/design/)(?:[a-z]+/)?${escaped}'`).test(source)
}

/**
 * The story files that show a component: its own `<name>.stories.tsx`, plus every story file
 * importing it. A component no story imports (a part of another) falls back to the stories of
 * the files importing it. `sources` maps every repo-relative file of `components/design` to its text.
 */
export function storiesFor(name: string, sources: Record<string, string>): string[] {
  const files = Object.keys(sources)
  const isStory = (file: string) => file.endsWith(STORY_SUFFIX)
  const isHelper = (file: string) => !isStory(file) && file.includes('/story/')
  const importers = (module: string) =>
    files.filter(
      (file) =>
        (isStory(file) || moduleName(file) !== module) &&
        importsModule(sources[file] as string, module),
    )
  // A story file reaches a component through a helper in story/ as well, so the helper's own importers count.
  const storyImporters = (module: string, seen = new Set<string>()): string[] => {
    if (seen.has(module)) return []
    seen.add(module)
    return importers(module).flatMap((file) =>
      isStory(file) ? [file] : isHelper(file) ? storyImporters(moduleName(file), seen) : [],
    )
  }
  const found = new Set(
    files.filter((file) => isStory(file) && baseName(file, STORY_SUFFIX) === name),
  )
  for (const file of storyImporters(name)) found.add(file)
  if (!found.size) {
    for (const parent of importers(name)) {
      for (const file of storyImporters(moduleName(parent))) found.add(file)
    }
  }
  return [...found].sort()
}

interface Payload {
  status?: string
  message?: string
  violations?: string[]
}

export interface StoryEvent {
  name: string
  payload: unknown
}

/** The error text of a story that failed, from the events Storybook's channel emitted, or undefined. */
export function storyFailure(events: StoryEvent[]): string | undefined {
  const finished = events.find((event) => event.name === 'storyFinished')?.payload as
    | Payload
    | undefined
  const thrown = events.find((event) =>
    ['playFunctionThrewException', 'storyThrewException', 'storyErrored'].includes(event.name),
  )?.payload as Payload | undefined
  if (finished?.status === 'success' && !thrown) return undefined
  if (thrown?.message) return thrown.message
  if (thrown) return 'the story threw an error'
  if (!finished) return 'the story never reported that it finished'
  if (finished?.violations?.length) return `accessibility: ${finished.violations.join(', ')}`
  return 'the play function or a check failed'
}
