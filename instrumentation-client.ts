import { pageLoadContext, trackPageState } from '@/lib/browser/page-load'
import { startDatadog } from '@/lib/logging/datadog-client'

export { onRouterTransitionStart } from '@gregrickaby/next-datadog/client'

/* The values come from `next.config.ts`, which inlines them at build time. */
startDatadog({
  applicationId: process.env.DD_APPLICATION_ID,
  clientToken: process.env.DD_CLIENT_TOKEN,
  site: process.env.DD_SITE,
  service: process.env.DD_SERVICE,
  env: process.env.DD_ENV,
  version: process.env.DD_VERSION,
  // Why this document loaded, read before this page starts writing its own note.
  context: { page_load: pageLoadContext() },
})
trackPageState()
