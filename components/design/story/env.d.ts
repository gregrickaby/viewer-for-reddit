/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The theme a Storybook test project pins, set in vitest.config.ts. */
  readonly SB_THEME?: 'light' | 'dark'
  /** `true` only where the approved screenshots are compared, set in vitest.config.ts. */
  readonly SB_SCREENSHOTS?: 'true'
}
