import { renderToStaticMarkup } from 'react-dom/server'

import preview from '@/.storybook/preview'
import { expectDocument } from '@/components/design/story/document-checks'
import { DocumentFrame } from '@/components/design/story/document-frame'
import { GlobalErrorScreen } from '@/components/site/global-error-screen'

const body = renderToStaticMarkup(<GlobalErrorScreen onRetry={() => {}} />)

const meta = preview.meta({
  title: 'Pages/Global error',
  component: DocumentFrame,
  parameters: { layout: 'fullscreen' },
})

/** @summary the last-resort error, which replaces the whole page */
export const Default = meta.story({
  args: {
    html: `<!doctype html><html lang="en" style="color-scheme:light dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>${body}</body></html>`,
  },
  play: async ({ canvasElement }) => {
    await expectDocument(canvasElement)
  },
})
