import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)),
      // `server-only` throws outside a React Server environment; tests run in plain Node.
      'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: {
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
    coverage: {
      provider: 'v8',
      include: [
        'lib/**/*.{ts,tsx}',
        'app/**/*.{ts,tsx}',
        'components/**/*.{ts,tsx}',
        'scripts/**/*.ts',
        'stylelint/**/*.ts',
        'oxlint/**/*.ts',
        'proxy.ts',
        'instrumentation.ts',
      ],
      exclude: [
        // quicktype output: exercised through the curated schemas, not hand-written logic.
        'lib/reddit/schemas/generated.ts',
        '**/*.d.ts',
      ],
      reporter: ['text-summary', 'text', 'html', 'lcov'],
      // Enforced minimums (project requirement). Raising them is fine; lowering them is not.
      thresholds: {
        branches: 95,
        functions: 95,
        lines: 95,
        statements: 95,
      },
    },
  },
})
