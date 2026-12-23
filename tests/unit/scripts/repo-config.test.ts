import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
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

  /** A job's own text in ci.yml, up to the next job. */
  const job = (name: string) =>
    read('.github/workflows/ci.yml')
      .split(/\n(?= {2}\S)/)
      .find((text) => text.startsWith(`  ${name}:\n`)) ?? ''

  it('reports each ci.yml job under its id, which the required checks match', () => {
    expect(read('.github/workflows/ci.yml')).not.toMatch(/\n {4}name: /)
  })

  it.each(['e2e', 'storybook'])(
    'passes the %s gate only after its tests passed, now or before',
    (gate) => {
      const text = job(gate)
      expect(text).toContain(`\n    needs: [changes, ${gate}-tests]\n`)
      expect(text).toContain('\n    if: always()\n')
      expect(text).toContain(
        [
          '      - env:',
          '          CHANGES: ${{ needs.changes.result }}',
          `          PASSED_BEFORE: \${{ needs.changes.outputs.${gate}-passed }}`,
          `          TESTS: \${{ needs.${gate}-tests.result }}`,
          '        run: |\n',
        ].join('\n'),
      )

      const script = /run: \|\n((?: {10}.*\n)+)/.exec(text)?.[1] ?? ''
      for (const CHANGES of ['success', 'failure', 'cancelled']) {
        for (const PASSED_BEFORE of ['true', '']) {
          for (const TESTS of ['success', 'failure', 'cancelled', 'skipped']) {
            const env = { ...process.env, CHANGES, PASSED_BEFORE, TESTS }
            const { status } = spawnSync('bash', ['-e', '-c', script], { env })
            const passed =
              CHANGES === 'success' && (PASSED_BEFORE === 'true' || TESTS === 'success')
            expect(status, `${CHANGES}/${PASSED_BEFORE}/${TESTS}`).toBe(passed ? 0 : 1)
          }
        }
      }

      // The marker is written and saved by this job alone, after the check above, on a pass.
      const after = text.slice(text.indexOf(script) + script.length)
      expect(after.match(/- if: .*/g)).toEqual(
        Array(2).fill(`- if: needs.${gate}-tests.result == 'success'`),
      )
      expect(after).toContain(`key: passed-${gate}-\${{ needs.changes.outputs.${gate}-hash }}`)
      expect(read('.github/workflows/ci.yml').match(/actions\/cache\/save@/g)).toHaveLength(2)
    },
  )

  // A fork's pull request can save a cache that its own next run reads, so it gets no markers.
  it.each(['e2e', 'storybook'])('looks up no %s pass marker for a fork', (gate) => {
    const step = job('changes')
      .split(/\n(?= {6}- )/)
      .find((text) => text.startsWith(`      - id: ${gate}-marker\n`))
    expect(step).toContain(
      "\n        if: github.event_name == 'push' || github.event.pull_request.head.repo.full_name == github.repository\n",
    )
    // A skipped step's output is empty, which must run the tests.
    expect(job(`${gate}-tests`)).toContain(
      `\n    if: needs.changes.outputs.${gate}-passed != 'true'\n`,
    )
  })

  // `npm run check` generates the CSS module types; `next build` type-checks without them.
  it('type-checks a clean checkout in the check job, as next build does', () => {
    expect(job('check')).toMatch(/- run: npm run typecheck:clean\n/)
  })

  // Playwright's image resolves `system-ui` to a narrower font, which breaks text-width stories.
  it('gives the Storybook tests their fonts before they run', () => {
    const text = job('storybook-tests')
    const fonts = text.indexOf('FONTCONFIG_FILE=$GITHUB_WORKSPACE/.github/fonts.conf')
    expect(fonts).toBeGreaterThan(-1)
    expect(fonts).toBeLessThan(text.indexOf('- run: npm run test:storybook'))
    expect(read('.github/fonts.conf')).toContain('<string>system-ui</string>')
  })

  it('lets no job or step hide a failure', () => {
    expect(read('.github/workflows/ci.yml')).not.toContain('continue-on-error')
    expect(job('e2e-tests')).toMatch(
      /- run: npm run test:e2e -- --shard=\S+ matrix\.shard \}\}\/2\n/,
    )
    expect(job('storybook-tests')).toMatch(/- run: npm run test:storybook\n/)
    expect(job('storybook-tests')).toMatch(/- run: npm run storybook:build\n/)
  })

  // inputs-hash.sh leaves app/*.ts out of the Storybook hash, which holds only while this does.
  it('keeps app code out of everything Storybook loads', () => {
    const files = ['.storybook', 'components'].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: 'utf8' })
        .map((file) => path.join(root, file))
        .filter((file) => /^\.storybook|^components\/design\/|\.stories\./.test(file))
        .filter((file) => /\.(tsx?|mdx)$/.test(file) && statSync(file).isFile()),
    )
    const seen = new Set(files)
    // Imports, re-exports and dynamic imports; `import type` loads nothing.
    const imports =
      /^(?:import|export)(?! type\b)[^'"`;]*?['"]((?:@\/|\.\.?\/)[^'"]*)['"]|\bimport\(\s*['"]((?:@\/|\.\.?\/)[^'"]*)['"]/gm
    for (const file of seen) {
      for (const match of readFileSync(file, 'utf8').matchAll(imports)) {
        const spec = match[1] ?? match[2] ?? ''
        const base = spec.startsWith('@/') ? spec.slice(2) : path.join(path.dirname(file), spec)
        const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
          .map((end) => base + end)
          .find((target) => statSync(target, { throwIfNoEntry: false })?.isFile())
        expect(found, `${file} imports ${spec}`).toBeDefined()
        if (found && /\.(tsx?|mdx)$/.test(found)) seen.add(found)
      }
    }
    expect(seen).toContain('components/islands/post-stack.tsx')
    expect([...seen].filter((file) => /^app\/.*\.tsx?$/.test(file))).toEqual([])
  })
})
