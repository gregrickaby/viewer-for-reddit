import { fileURLToPath } from 'node:url'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'
import type { CoverageOptions } from 'vitest/node'

/*
 * Each story runs once, in Chromium on a desktop in light. A story tagged `webkit`, one that
 * depends on WebKit or on a phone screen, also runs in WebKit on a phone. The sidebar widget
 * and the coverage script run Chromium only: the widget names its one project itself, and V8
 * coverage needs Chromium.
 */
const widget = process.env.VITEST_STORYBOOK === 'true'
const everyBrowser = !widget && process.env.STORYBOOK_COVERAGE !== '1'

function storybookProject(browser: 'chromium' | 'webkit') {
  const phone = browser === 'webkit'
  return {
    extends: true,
    plugins: [
      storybookTest({
        configDir: fileURLToPath(new URL('./.storybook', import.meta.url)),
        storybookScript: 'npm run storybook',
        // Storybook sets each story's size from the `viewport` global, so the project pins it.
        // 390x739 is a real visitor size.
        initialGlobals: {
          theme: 'light',
          ...(phone && { viewport: { value: 'phone390', isRotated: false } }),
        },
        ...(phone && { tags: { include: ['webkit'] } }),
      }),
    ],
    test: {
      name: `storybook-${browser}`,
      api: { host: '127.0.0.1' },
      browser: {
        enabled: true,
        headless: true,
        // Touch makes `pointer: coarse` apply.
        provider: playwright(phone ? { contextOptions: { hasTouch: true, isMobile: true } } : {}),
        instances: [{ browser }],
      },
    },
  }
}

const storybookProjects = everyBrowser
  ? [storybookProject('chromium'), storybookProject('webkit')]
  : [storybookProject('chromium')]

const unitCoverage: CoverageOptions = {
  provider: 'v8',
  include: [
    'lib/**/*.{ts,tsx}',
    'app/**/*.{ts,tsx}',
    'components/**/*.{ts,tsx}',
    'scripts/**/*.ts',
    'tools/lib/cli.ts',
    'tools/lib/png.ts',
    'tools/lib/snapshot.ts',
    'tools/lib/steps.ts',
    'stylelint/**/*.ts',
    'oxlint/**/*.ts',
    'proxy.ts',
    'instrumentation.ts',
  ],
  exclude: [
    // quicktype output: exercised through the curated schemas, not hand-written logic.
    'lib/reddit/schemas/generated.ts',
    '**/*.d.ts',
    // Stories are exercised by the storybook project, not the unit suite.
    '**/*.stories.tsx',
    'components/design/story/**',
  ],
  reporter: ['text-summary', 'text', 'html', 'lcov'],
  // Enforced minimums (project requirement). Raising them is fine; lowering them is not.
  thresholds: {
    branches: 95,
    functions: 95,
    lines: 95,
    statements: 95,
  },
}

// The Storybook project measures components/design only, with no minimum: the unit suite owns the thresholds.
const designCoverage: CoverageOptions = {
  provider: 'v8',
  include: ['components/design/**/*.{ts,tsx}'],
  exclude: ['**/*.d.ts', '**/*.stories.tsx', 'components/design/story/**'],
  reporter: ['text-summary', 'text', 'html'],
}

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)),
      // `server-only` throws outside a React Server environment; tests run in plain Node.
      'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          // Node by default; component tests opt into a DOM with `// @vitest-environment happy-dom`.
          environment: 'node',
          include: ['tests/unit/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/setup-env.ts'],
          // The package imports `server-only`; inlining lets the alias above stub it.
          server: { deps: { inline: [/@gregrickaby\/next-datadog/] } },
          restoreMocks: true,
          unstubGlobals: true,
          // CSS Modules resolve to their plain class names so markup assertions stay readable.
          css: { include: [/\.module\.css$/], modules: { classNameStrategy: 'non-scoped' } },
        },
      },
      ...storybookProjects,
    ],
    coverage: everyBrowser ? unitCoverage : designCoverage,
  },
})
