'use client'

import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

/*
 * The design `EmptyState` with its `Button`, written out: this page replaces the root layout and
 * loads no stylesheet. Colors and type are the values of `app/styles/redesign-tokens.css`
 * (surface-page, text-1, text-2, primary-fill, primary-fill-hover, primary-contrast, focus-ring,
 * type-state-title, type-body, type-button).
 */
const STYLES = `
body{margin:0;background:light-dark(#fff, #0e1113);color:light-dark(#181c1f, #eef1f3);font:400 16px/22px -apple-system,system-ui,'Segoe UI',roboto,'Helvetica Neue',arial,sans-serif}
main{box-sizing:border-box;max-inline-size:480px;margin-inline:auto;padding:2rem 1rem;text-align:center;overflow-wrap:anywhere}
h1{margin:0;font:700 24px/28px -apple-system,system-ui,'Segoe UI',roboto,'Helvetica Neue',arial,sans-serif;text-wrap:balance}
p{margin:.5rem 0 0;color:light-dark(#5c6c74, #8ba2ad)}
button{position:relative;height:40px;margin-block-start:1rem;padding:0 .75rem;border:0;border-radius:999px;background:light-dark(#000, #eef1f3);color:light-dark(#fff, #000);font:600 14px/20px -apple-system,system-ui,'Segoe UI',roboto,'Helvetica Neue',arial,sans-serif;cursor:pointer}
button:active{background:light-dark(#21272a, #fff)}
button:focus-visible{outline:2px solid light-dark(#01668d, #02b9fb);outline-offset:2px}
@media (hover:hover){button:hover{background:light-dark(#21272a, #fff)}}
@media (pointer:coarse){button::after{content:'';position:absolute;inset:-2px 0}}
@media (forced-colors:active){button{border:1px solid ButtonText}}
`

/**
 * The last-resort error page: it replaces the root layout, so it brings its own
 * <html> and styles, following the OS color scheme.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => addNextjsError(error), [error])

  return (
    <html lang="en" style={{ colorScheme: 'light dark' }}>
      <body>
        <title>Something went wrong · Reddit Viewer</title>
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <style>{STYLES}</style>
        <main>
          <div role="alert">
            <h1>Something went wrong</h1>
            <p>Reddit Viewer hit an unexpected error. Trying again usually works.</p>
          </div>
          <button onClick={() => retry()} type="button">
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
