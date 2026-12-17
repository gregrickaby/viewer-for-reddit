import { fileURLToPath } from 'node:url'
import { defineMain } from '@storybook/nextjs-vite/node'
import { mergeConfig, type Plugin } from 'vite'

import { LEVEL_ORDER, STORY_CATEGORIES } from './categories.ts'

/*
 * The pseudo states addon rewrites every stylesheet rule and throws on the view transition
 * type selectors in base.css. Stories have no page transitions, so they are dropped here.
 */
const dropViewTransitionTypes: Plugin = {
  name: 'drop-view-transition-types',
  transform(code, id) {
    if (!id.endsWith('app/styles/base.css')) return null
    return code.replace(/\n *:root:active-view-transition-type\([^)]*\)::[^{]*\{[^}]*\}\n/g, '\n')
  },
}

export default defineMain({
  framework: '@storybook/nextjs-vite',
  stories: ['../components/design/**/*.mdx', '../components/design/**/*.stories.@(ts|tsx)'],
  addons: [
    '@storybook/addon-docs',
    '@storybook/addon-a11y',
    '@storybook/addon-vitest',
    '@storybook/addon-themes',
    'storybook-addon-pseudo-states',
  ],
  core: { disableTelemetry: true },
  features: {
    componentsManifest: true,
    sidebarOnboardingChecklist: false,
    menuOnboardingChecklist: false,
    // TypeScript 7.0 can't run server-side docgen, so react-docgen reads the props.
    docgenServer: false,
  },
  typescript: { reactDocgen: 'react-docgen' },
  viteFinal: (config) =>
    mergeConfig(config, {
      plugins: [dropViewTransitionTypes],
      resolve: { alias: { '@': fileURLToPath(new URL('../', import.meta.url)) } },
    }),
  storySorts: [
    {
      order: STORY_CATEGORIES.flatMap((category) =>
        LEVEL_ORDER[category] ? [category, LEVEL_ORDER[category]] : [category],
      ),
    },
  ],
})
