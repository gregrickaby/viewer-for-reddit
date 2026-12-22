import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(file, 'utf8')

describe('repository configuration', () => {
  it('gives every path an owner', () => {
    expect(read('.github/CODEOWNERS')).toMatch(/^\*\s+@gregrickaby$/m)
  })

  it('starts MCP servers at an exact version', () => {
    const { mcpServers } = JSON.parse(read('.mcp.json')) as {
      mcpServers: Record<string, { args: string[] }>
    }
    for (const { args } of Object.values(mcpServers)) {
      expect(args.at(-1)).toMatch(/@\d+\.\d+\.\d+$/)
    }
  })

  it('pins every CI action to a commit', () => {
    const uses = read('.github/workflows/ci.yml').match(/uses: .+/g) ?? []
    expect(uses.length).toBeGreaterThan(0)
    for (const line of uses) expect(line).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/)
  })

  it('fails the browser jobs, instead of skipping them, when the change check fails', () => {
    const jobs = read('.github/workflows/ci.yml')
      .split(/\n(?= {2}\S)/)
      .filter((job) => job.includes('needs: changes'))
    expect(jobs).toHaveLength(3)
    for (const job of jobs) {
      expect(job).toContain("if: ${{ !cancelled() && needs.changes.outputs.code != 'false' }}")
      expect(job).toMatch(/- if: needs\.changes\.result != 'success'\n\s+run: exit 1/)
    }
  })
})
