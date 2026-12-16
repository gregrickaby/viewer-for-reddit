/*
 * Runs one step that starts a grandchild `sleep`, writing its pid to the file in argv[2],
 * so a test can signal this process and check nothing is left behind.
 */
import { runSteps } from '@/tools/lib/steps'

const pidFile = process.argv[2] as string
process.exit(
  await runSteps([
    {
      name: 'sleeper',
      command: 'sh',
      args: ['-c', `sleep 60 & echo $! > ${pidFile}; wait`],
    },
  ]),
)
