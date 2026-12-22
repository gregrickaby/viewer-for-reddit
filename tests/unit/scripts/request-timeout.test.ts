import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const PRELOAD = './scripts/request-timeout.cjs'
const PROBE = `
const server = require('node:http').createServer()
server.listen(0, () => {
  process.stdout.write(String(server.requestTimeout))
  server.close()
})
`

describe('the server npm start runs', () => {
  it('lets an upload take as long as the send to storage may', () => {
    const out = execFileSync(process.execPath, ['--require', PRELOAD, '--eval', PROBE])
    expect(Number(out)).toBe(10 * 60_000)
  })

  it('loads the preload, beside the trace one', () => {
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: { start: string }
    }
    expect(scripts.start).toContain(`--require ${PRELOAD}`)
    expect(scripts.start).toContain('--require dd-trace/init')
  })
})
