/*
 * The end-of-work check for design changes: format check, `npm run check`, then every
 * story in every browser project, once each, stopping at the first failure.
 *
 *   npm run verify:design
 *
 * Never updates the approved pictures (`test:storybook` runs with `--update=none`). Prints
 * `ok`, or the failed step and the last 40 lines of its output.
 */
import { runSteps } from '@/tools/lib/steps'

process.exit(
  await runSteps([
    { name: 'format:check', command: 'npm', args: ['run', 'format:check'] },
    { name: 'check', command: 'npm', args: ['run', 'check'] },
    { name: 'test:storybook', command: 'npm', args: ['run', 'test:storybook'], lock: true },
  ]),
)
