import { datadogLogs } from '@datadog/browser-logs'
import { nextjsPlugin } from '@datadog/browser-rum-nextjs'
import { datadogRum } from '@datadog/browser-rum-slim'
import {
  isBlockedTracker,
  isBot,
  isCancelledPrefetch,
  isIntervention,
  isResizeObserverLoop,
  isThirdPartyError,
} from '@gregrickaby/next-datadog/client'

import { scrubStrings, scrubText } from '@/lib/logging/scrub-private'

interface DatadogOptions {
  applicationId?: string
  clientToken?: string
  site?: string
  service?: string
  env?: string
  version?: string
  /** Global context set on RUM and browser logs. */
  context: Record<string, unknown>
}

/**
 * Starts browser RUM and logs, unless the ids are missing or a bot is visiting. It drops noise
 * with the package's filters, and calls the SDKs itself because `initDatadog` takes no privacy
 * options: no page text in click names, and no usernames or searched words in what is sent.
 */
export function startDatadog({ applicationId, clientToken, context, ...options }: DatadogOptions) {
  if (!applicationId || !clientToken || isBot(navigator)) return

  const shared = {
    clientToken,
    site: options.site,
    service: options.service,
    env: options.env,
    version: options.version || undefined,
  }

  datadogRum.init({
    ...shared,
    applicationId,
    // The slim SDK bundles no session replay code: no DOM, text, or input value is recorded.
    sessionSampleRate: 100,
    // Off: a page can load dozens of images, and each one would be an event.
    trackResources: false,
    trackUserInteractions: true,
    trackLongTasks: true,
    // A click is named only by a `data-dd-action-name` attribute, which must be a fixed string.
    // Without one, its text and attributes, such as a username or a link, are left out.
    defaultPrivacyLevel: 'mask',
    enablePrivacyForActionName: true,
    // Trace headers on the site's own requests, so a slow interaction in RUM links to its server trace in APM.
    allowedTracingUrls: [(url) => new URL(url, location.href).origin === location.origin],
    traceSampleRate: 100,
    plugins: [nextjsPlugin()],
    beforeSend: (event) => {
      // Next sends caught render errors to console.error too; the error boundaries report them once.
      if (
        event.type === 'error' &&
        (event.error.source === 'console' ||
          isCancelledPrefetch(event.error.resource?.status_code, event.error.resource?.url) ||
          isResizeObserverLoop(event.error.message) ||
          isIntervention(event.error.source, event.error.message) ||
          isThirdPartyError(event.error.source, event.error.stack, location.origin) ||
          // The SDK throws away changes to `causes`, so one holding a name or searched words is dropped.
          event.error.causes?.some(({ message, stack = '' }) => {
            const text = `${message}\n${stack}`
            return scrubText(text) !== text
          }))
      ) {
        return false
      }
      scrubStrings(event)
      return true
    },
  })

  datadogLogs.init({
    ...shared,
    forwardErrorsToLogs: true,
    beforeSend: (log) => {
      if (
        log.status === 'error' &&
        (isCancelledPrefetch(log.http?.status_code, log.http?.url) ||
          isBlockedTracker(log.http?.status_code, log.http?.url) ||
          isResizeObserverLoop(log.message) ||
          isIntervention(log.origin, log.message) ||
          isThirdPartyError(log.origin, log.error?.stack, location.origin))
      ) {
        return false
      }
      // For a failed request that got an answer, the SDK puts the response body in the stack.
      if (log.origin === 'network' && log.http?.status_code && log.error) delete log.error.stack
      scrubStrings(log)
      return true
    },
  })

  for (const [key, value] of Object.entries(context)) {
    datadogRum.setGlobalContextProperty(key, value)
    datadogLogs.setGlobalContextProperty(key, value)
  }
}
