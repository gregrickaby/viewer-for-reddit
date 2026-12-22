import { fileURLToPath } from 'node:url'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'
import type { CoverageOptions } from 'vitest/node'

/*
 * Storybook tests run in the browsers visitors use, on a desktop and on a phone, in both
 * themes. The sidebar widget and the coverage script run Chromium on the desktop in light only:
 * the widget names its one project itself, and V8 coverage needs Chromium.
 *
 * The approved screenshots are macOS baselines, because the design uses the device font. Only
 * the full run on macOS compares them (`SB_SCREENSHOTS`); anywhere else they are skipped.
 */
const widget = process.env.VITEST_STORYBOOK === 'true'
const everyBrowser = !widget && process.env.STORYBOOK_COVERAGE !== '1'
const compareScreenshots = everyBrowser && process.platform === 'darwin'
const storybookRun = process.argv.some((arg) => arg.includes('storybook'))
if (storybookRun && everyBrowser && !compareScreenshots) {
  console.info('Screenshot comparison skipped: the baselines are macOS only.')
}

type Theme = 'light' | 'dark'
type Device = 'desktop' | 'phone'

// Storybook sets each story's size from the `viewport` global, so the project pins it. 390x739
// is a real visitor size; touch makes `pointer: coarse` apply.
const devices: Record<
  Device,
  { globals: Record<string, unknown>; browsers: ('chromium' | 'webkit')[] }
> = {
  desktop: { globals: {}, browsers: ['chromium', 'webkit'] },
  phone: {
    globals: { viewport: { value: 'phone390', isRotated: false } },
    browsers: ['chromium', 'webkit'],
  },
}

function storybookProject(theme: Theme, device: Device) {
  const phone = device === 'phone'
  return {
    extends: true,
    plugins: [
      storybookTest({
        configDir: fileURLToPath(new URL('./.storybook', import.meta.url)),
        storybookScript: 'npm run storybook',
        initialGlobals: { theme, ...devices[device].globals },
      }),
    ],
    test: {
      name: `storybook-${theme}-${device}`,
      // Vitest writes screenshot baselines only when its server allows writes; this one listens on
      // this machine only.
      api: { host: '127.0.0.1', allowWrite: true },
      // The environment story compares this with the theme the page really rendered.
      // `SB_SCREENSHOTS` turns on `expectApprovedLook()` in the stories.
      env: { SB_THEME: theme, ...(compareScreenshots && { SB_SCREENSHOTS: 'true' }) },
      browser: {
        enabled: true,
        headless: true,
        // A small tolerance for anti-aliasing; the default (0.1) hides a slightly changed fill.
        expect: { toMatchScreenshot: { comparatorOptions: { threshold: 0.02 } } },
        provider: playwright(phone ? { contextOptions: { hasTouch: true, isMobile: true } } : {}),
        // Vitest names each instance's project after it, so the names carry the theme and device.
        // The one instance of the widget and coverage runs takes the project's name.
        instances: everyBrowser
          ? devices[device].browsers.map((browser) => ({
              browser,
              name: `storybook-${theme}-${device}-${browser}`,
            }))
          : [{ browser: 'chromium' as const }],
      },
    },
  }
}

const storybookProjects = everyBrowser
  ? (['light', 'dark'] as const).flatMap((theme) => [
      storybookProject(theme, 'desktop'),
      storybookProject(theme, 'phone'),
    ])
  : [storybookProject('light', 'desktop')]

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
