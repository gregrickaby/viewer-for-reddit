import { initDatadog } from '@gregrickaby/next-datadog/client'

export { onRouterTransitionStart } from '@gregrickaby/next-datadog/client'

/* The values come from `next.config.ts`, which inlines them at build time. */
initDatadog({
  applicationId: process.env.DD_APPLICATION_ID,
  clientToken: process.env.DD_CLIENT_TOKEN,
  site: process.env.DD_SITE,
  service: process.env.DD_SERVICE,
  env: process.env.DD_ENV,
  version: process.env.DD_VERSION,
})
