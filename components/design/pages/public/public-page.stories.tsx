import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'

const meta = preview.meta({
  title: 'Templates/Public page',
  component: SiteShell,
  parameters: { layout: 'fullscreen' },
})

/**
 * The frame of every signed-out page: the header with the page links, the main column, and the
 * footer with the disclaimer.
 *
 * @summary the signed-out pages' frame
 */
export const Default = meta.story({
  args: {
    children: (
      <div className={site.content}>
        <section className={site.intro}>
          <h1>Page title</h1>
          <p className={site.lead}>The page goes here.</p>
        </section>
      </div>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectScreen(canvasElement, { framed: true })
  },
})
