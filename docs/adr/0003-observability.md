# 0003. Observability

- Date: 2026-09-30
- Status: Accepted

## Context

The app sends logs, errors, and browser sessions to Datadog. Server logs go to the Logs Intake API by plain `fetch`, so they work in the proxy and the Node runtime. Every level ships to Datadog. No reason for sending every level was recorded.

APM tracing was added with the Datadog work, removed the same day (Vercel functions cannot run the Datadog Agent), and restored on 2026-10-11 for Coolify, where the Agent runs beside the app.

## Decision

Server code logs through `lib/datadog/server.ts`, which posts to the Logs Intake API in production and writes to the console otherwise. Browser code logs through `lib/datadog/client.ts`; browser monitoring starts only when `DD_APPLICATION_ID` and `DD_CLIENT_TOKEN` are set.

`npm start` preloads `dd-trace` with `NODE_OPTIONS='--require dd-trace/init'`, because it must patch Node's module loader before Next loads. Traces go to the Datadog Agent beside the app. Log entries carry the active span's `dd.trace_id` and `dd.span_id`.

## Consequences

- Never use `console`, except as the fallback inside `lib/datadog/server.ts`.
- Log at `info` only for explicit user actions (sign-in, sign-out) and real warnings or errors.
- Delete per-request or per-navigation logs rather than downgrading them, even if docs call them intentional.
- Keep the `dd-trace` preload in `npm start`.
