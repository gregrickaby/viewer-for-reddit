import { SampleFeed } from '@/components/design/feed/sample-feed'
import { Button } from '@/components/design/ui/button'
import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'
import site from '@/components/site/site.module.css'
import { SAMPLE_POSTS } from '@/lib/site'

export const REDDIT_APPS = 'https://www.reddit.com/prefs/apps'

const ERROR_MESSAGES = {
  denied: "Sign-in was cancelled on Reddit. Try again when you're ready.",
  state: 'That sign-in attempt expired or was already used. Please try again.',
  exchange: "Reddit didn't finish signing you in. Please try again in a moment.",
  session_expired: 'Your session ended. Sign in again to pick up where you left off.',
  revoke_failed: (
    <span>
      You&apos;re signed out, but Reddit didn&apos;t confirm that it removed this app&apos;s access.
      Remove it in your{' '}
      <a href={REDDIT_APPS} rel="noopener noreferrer" target="_blank">
        Reddit app settings
      </a>
      .
    </span>
  ),
} as const

type ErrorCode = keyof typeof ERROR_MESSAGES

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_MESSAGES, value)
}

/** Submits the form around it, or the one `form` names. */
export function SignInButton({ form }: { form?: string }) {
  return (
    <Button form={form} size="lg" type="submit">
      Sign in with Reddit
    </Button>
  )
}

/** Plain GET form so sign-in works before hydration or without JavaScript. */
export function SignInForm({ id, next }: { id?: string; next?: string }) {
  return (
    <form action="/api/auth/login" className={site.signIn} id={id} method="get">
      {next ? <input name="next" type="hidden" value={next} /> : null}
      <SignInButton />
    </form>
  )
}

/** Why the last try failed, when the address says, and the button. */
export function SignInPanel({ error, id, next }: { error?: unknown; id?: string; next?: string }) {
  const code = isErrorCode(error) ? error : null

  return (
    <>
      {code ? (
        <div className={site.alert} role="alert">
          <Notice>
            <Icon name="spoiler" size={20} />
            {ERROR_MESSAGES[code]}
          </Notice>
        </div>
      ) : null}
      <SignInForm id={id} next={next} />
    </>
  )
}

/** The same GET request as the form, as a link, so the preview works without JavaScript. */
function signInHref(next?: string) {
  return next ? `/api/auth/login?${new URLSearchParams({ next })}` : '/api/auth/login'
}

export function LandingPreview({ next }: { next?: string }) {
  return <SampleFeed href={signInHref(next)} label="Sign in with Reddit" posts={SAMPLE_POSTS} />
}
