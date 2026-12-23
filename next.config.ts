import type { NextConfig } from 'next'
import { datadogEnv } from '@gregrickaby/next-datadog/config'

/*
 * `datadogEnv` inlines the DD_* values the browser SDK needs at build time. `env` does
 * the job of the `NEXT_PUBLIC_` prefix, which the project forbids. The client token is
 * public by design; the API key stays server-side.
 */
const nextConfig: NextConfig = {
  env: datadogEnv({ service: 'viewer-for-reddit' }),
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  poweredByHeader: false,
  // `proxy.ts` needs the router's headers and `_rsc` to keep a full post page in place.
  skipProxyUrlNormalize: true,
  // Coolify sets SOURCE_COMMIT. Tabs left open across a deploy reload instead of mixing builds.
  deploymentId: process.env.SOURCE_COMMIT,
  // Version 9 served profiles at /u/name, so old links still arrive there.
  redirects() {
    return [
      {
        source: '/u/:username',
        destination: '/user/:username',
        permanent: true,
      },
    ]
  },
  experimental: {
    // Splits CSS by which routes import it. A higher requestCost merges more: signed-in pages fetch
    // fewer files, and every page gets some styles it doesn't use. Much higher and signed-out pages
    // load most of the app's styles before they paint.
    // Storybook loads this file as a build without Turbopack, where Next refuses the option.
    cssChunking: process.env.STORYBOOK ? undefined : { type: 'graph', requestCost: 60_000 },
    // Runs the React Compiler natively instead of through Babel: about 15% faster builds here.
    turbopackRustReactCompiler: true,
    // Retries navigations, prefetches, and Server Actions after a dropped connection.
    useOffline: true,
    // The browser reuses a visited page for 30 minutes, and refresh() clears them.
    staleTimes: { dynamic: 1800 },
    serverActions: {
      // Comments cap at 10k characters; nothing else we submit is large.
      bodySizeLimit: '100kb',
    },
  },
}

export default nextConfig
