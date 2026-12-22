import type { Metadata } from 'next'

import { signOut } from '@/app/actions/auth'
import { Button, ButtonLink } from '@/components/design/ui/button'
import { SiteShell } from '@/components/site/site-shell'
import site from '@/components/site/site.module.css'
import { SITE } from '@/lib/site'

export const metadata: Metadata = { title: 'Sign out', robots: { index: false, follow: false } }

/** Asks before signing out, for a reader whom another site sent to the sign-out address. */
export default function SignOutPage() {
  return (
    <SiteShell>
      <div className={site.content}>
        <section aria-labelledby="signout-title" className={site.intro}>
          <h1 id="signout-title">Sign out?</h1>
          <p className={site.lead}>You’re about to sign out of {SITE.name}.</p>
          <div className={site.buttons}>
            <form action={signOut}>
              <Button size="lg" type="submit">
                Sign out
              </Button>
            </form>
            <ButtonLink href="/" size="lg" variant="secondary">
              Stay signed in
            </ButtonLink>
          </div>
        </section>
      </div>
    </SiteShell>
  )
}
