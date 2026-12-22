/*
 * Verifies one design component: its unit tests, then its story files in every story
 * browser project (Chromium and WebKit, desktop and phone, light and dark). `--repeat N`
 * then runs the stories N more times in WebKit only, to catch a flaky play function.
 *
 *   npm run verify:component -- gallery [--repeat 3]
 *
 * Never updates the approved pictures. Prints `ok`, or the failed step and the last 40
 * lines of its output. An unknown name exits 1 and lists the valid names.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import {
  componentNames,
  parseVerifyComponent,
  storiesFor,
  testFilesFor,
  type VerifyComponentArgs,
} from '@/tools/lib/cli'
import { repoRoot, runSteps, type Step } from '@/tools/lib/steps'

function list(dir: string, suffix: string): string[] {
  return readdirSync(path.join(repoRoot, dir), { encoding: 'utf8', recursive: true })
    .filter((file) => file.endsWith(suffix) && !file.includes('__screenshots__'))
    .map((file) => `${dir}/${file}`)
}

let args: VerifyComponentArgs
try {
  args = parseVerifyComponent(process.argv.slice(2))
} catch (error) {
  console.log((error as Error).message)
  process.exit(1)
}

const storyFiles = list('components/design', '.stories.tsx').filter(
  (file) => !file.includes('/story/'),
)
const testFiles = [
  ...list('tests/unit/design', '.test.tsx'),
  ...list('tests/unit/design', '.test.ts'),
]
// The helpers in story/ count too: story files reach components through them.
const sources = Object.fromEntries(
  [
    ...list('components/design', '.tsx').filter(
      (file) => !(file.includes('/story/') && file.endsWith('.stories.tsx')),
    ),
  ].map((file) => [file, readFileSync(path.join(repoRoot, file), 'utf8')]),
)
// Only names that run: a test file with no story to show it can't be verified here.
const names = componentNames(storyFiles, testFiles).filter(
  (name) => storiesFor(name, sources).length,
)
if (!names.includes(args.name)) {
  console.log(`Unknown component "${args.name}". Valid names:\n${names.join('\n')}`)
  process.exit(1)
}

const files = { tests: testFilesFor(args.name, testFiles), stories: storiesFor(args.name, sources) }
if (!files.stories.length) {
  console.log(
    `"${args.name}" has no stories: no story file is named for it or imports it, directly or through another component.`,
  )
  process.exit(1)
}

const steps: Step[] = []
if (files.tests.length) {
  steps.push({
    name: 'unit tests',
    command: 'npx',
    args: ['vitest', 'run', '--project=unit', ...files.tests],
  })
}
{
  const run = ['vitest', 'run', '--update=none']
  steps.push({
    name: 'stories',
    command: 'npx',
    args: [...run, '--project=storybook-*', ...files.stories],
    lock: true,
  })
  for (let i = 1; i <= args.repeat; i++) {
    steps.push({
      name: `stories in WebKit, repeat ${i} of ${args.repeat}`,
      command: 'npx',
      args: [...run, '--project=storybook-*-webkit', ...files.stories],
      lock: true,
    })
  }
}

process.exit(await runSteps(steps))
