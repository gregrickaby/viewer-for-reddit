import type { Metadata } from 'next'

import { ButtonLink } from '@/components/design/ui/button'
import { FactTiles } from '@/components/design/ui/fact-tiles'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { OPEN_GRAPH, SITE, TWITTER } from '@/lib/site'

const description = `Support ${SITE.name}. Donations pay for hosting and keep it free and ad-free.`

export const metadata: Metadata = {
  title: 'Donate',
  description,
  alternates: { canonical: '/donate' },
  openGraph: { ...OPEN_GRAPH, title: `Support ${SITE.name}`, description, url: '/donate' },
  twitter: { ...TWITTER, title: `Support ${SITE.name}`, description },
}

const PAYS_FOR = [
  { title: 'Hosting and tools', body: <p>The server, the domain, and development tools.</p> },
  {
    title: 'Time to build',
    body: <p>New features, bug fixes, and keeping up with Reddit&apos;s API.</p>,
  },
]

const OTHER_WAYS = [
  {
    title: 'Star the project',
    body: (
      <p>
        <a href={SITE.links.github}>Star it on GitHub</a> so more people find it.
      </p>
    ),
  },
  {
    title: 'Report a bug',
    body: (
      <p>
        <a href={SITE.links.issues}>Report a bug or request a feature</a> in GitHub Issues.
      </p>
    ),
  },
  { title: 'Spread the word', body: <p>Tell a friend who reads Reddit.</p> },
]

export default function DonatePage() {
  return (
    <SiteShell current="/donate">
      <div className={site.content}>
        <section aria-labelledby="donate-title" className={site.intro}>
          <h1 id="donate-title">Support {SITE.name}</h1>
          <p className={site.lead}>
            {SITE.name} is free, open source, and ad-free. I build and maintain it in my spare time.
          </p>
        </section>

        <section aria-labelledby="give-title" className={site.section}>
          <h2 id="give-title">Ways to give</h2>
          <FactTiles
            items={SITE.donate.map((option) => ({
              title: option.label,
              body: (
                <>
                  <p>{option.handle}</p>
                  <ButtonLink
                    href={option.href}
                    rel="noopener noreferrer"
                    target="_blank"
                    variant="secondary"
                  >
                    Give with {option.label}
                  </ButtonLink>
                </>
              ),
            }))}
          />
        </section>

        <section aria-labelledby="pays-title" className={site.section}>
          <h2 id="pays-title">What donations pay for</h2>
          <FactTiles columns={2} items={PAYS_FOR} />
        </section>

        <section aria-labelledby="help-title" className={site.section}>
          <h2 id="help-title">Not ready to donate?</h2>
          <p className={site.lead}>That&apos;s fine. Here are other ways to help.</p>
          <FactTiles items={OTHER_WAYS} />
        </section>

        <section aria-labelledby="thanks-title" className={site.closing}>
          <h2 id="thanks-title">Thank you</h2>
          <p className={site.lead}>Every donation helps keep {SITE.name} free, even a small one.</p>
        </section>
      </div>
    </SiteShell>
  )
}
