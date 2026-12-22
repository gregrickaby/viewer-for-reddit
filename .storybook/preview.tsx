import '@/app/styles/layers.css'
import '@/app/styles/reset.css'
import '@/app/styles/tokens.css'
import '@/app/styles/design-tokens.css'
import '@/app/styles/public-tokens.css'
import '@/app/styles/base.css'
import '@/app/styles/utilities.css'
import './preview.css'

import addonA11y from '@storybook/addon-a11y'
import addonDocs from '@storybook/addon-docs'
import addonThemes, { withThemeByDataAttribute } from '@storybook/addon-themes'
import addonVitest from '@storybook/addon-vitest'
import { definePreview } from '@storybook/nextjs-vite'
import addonPseudoStates from 'storybook-addon-pseudo-states'

import { DocsPage } from './docs-page'

const consoleErrors: string[] = []
const inVitest = '__vitest_browser__' in globalThis

export default definePreview({
  addons: [addonDocs(), addonA11y(), addonVitest(), addonThemes(), addonPseudoStates()],
  decorators: [
    withThemeByDataAttribute({
      themes: { light: 'light', dark: 'dark', system: 'system' },
      defaultTheme: 'light',
      attributeName: 'data-theme',
    }),
  ],
  /*
   * Under Vitest, a console.error during a story, such as a React warning or a bad prop,
   * fails that story.
   */
  beforeEach: () => {
    if (!inVitest) return
    consoleErrors.length = 0
    const original = console.error
    console.error = (...args: unknown[]) => {
      consoleErrors.push(args.map(String).join(' '))
      original(...args)
    }
    return () => {
      console.error = original
    }
  },
  afterEach: () => {
    if (!consoleErrors.length) return
    const messages = consoleErrors.splice(0)
    throw new Error(`console.error during the story:\n${messages.join('\n')}`)
  },
  parameters: {
    a11y: {
      test: 'error',
      config: {
        // The owner matched reddit.com's colors even where contrast is low, so color-contrast
        // is reported under Incomplete for review and never fails a story.
        rules: [{ id: 'color-contrast', reviewOnFail: true }],
      },
    },
    docs: { page: DocsPage },
    layout: 'padded',
    nextjs: { appDirectory: true },
    viewport: {
      options: {
        phone: { name: 'Phone, 375', styles: { width: '375px', height: '812px' } },
        phone390: { name: 'Phone, 390x739', styles: { width: '390px', height: '739px' } },
        phone402: { name: 'Phone, 402x754', styles: { width: '402px', height: '754px' } },
        tablet1000: { name: 'Tablet, 1000x800', styles: { width: '1000px', height: '800px' } },
        desktop: { name: 'Desktop, 1905x945', styles: { width: '1905px', height: '945px' } },
      },
    },
  },
  tags: ['autodocs'],
})
