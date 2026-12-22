import preview from '@/.storybook/preview'
import { expectDocument } from '@/components/design/story/document-checks'
import { DocumentFrame } from '@/components/design/story/document-frame'
import { OFFLINE_SCREEN } from '@/lib/browser/service-worker'

const meta = preview.meta({
  title: 'Pages/Offline',
  component: DocumentFrame,
  parameters: { layout: 'fullscreen' },
})

/** @summary what the service worker shows when a page can't load */
export const Default = meta.story({
  args: { html: OFFLINE_SCREEN },
  play: async ({ canvasElement }) => {
    await expectDocument(canvasElement)
  },
})
