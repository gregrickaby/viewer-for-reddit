import type { Metadata } from 'next'

import { ButtonLink } from '@/components/design/ui/button'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { SITE } from '@/lib/site'

export const metadata: Metadata = { title: 'Not found' }

/**
 * An address this app doesn't have (the signed-in shell has its own for Reddit 404s).
 * It can't tell who is looking, so it links to `/`: the proxy sends signed-in
 * readers on to their feed and signed-out readers to the landing page.
 */
export default function NotFound() {
  return (
    <SiteShell>
      <div className={site.content}>
        <section aria-labelledby="not-found-title" className={site.intro}>
          <p aria-hidden="true" className={site.note}>
            404
          </p>
          <h1 id="not-found-title">This page doesn&apos;t exist</h1>
          <p className={site.lead}>Check the address, or head back to the start.</p>
          <div className={site.buttons}>
            <ButtonLink href="/" size="lg">
              Back to Home
            </ButtonLink>
            <ButtonLink href="/about" size="lg" variant="secondary">
              About {SITE.name}
            </ButtonLink>
          </div>
        </section>
      </div>
    </SiteShell>
  )
}
