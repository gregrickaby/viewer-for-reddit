/*
 * Run by `tests/unit/lib/logging/trace-scrub.test.ts` under the real tracer, as `npm start` runs the
 * server: it answers and makes requests whose addresses hold names, then exits to flush.
 */
import { once } from 'node:events'
import type * as Http from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'

import { scrubTraces } from '@/lib/logging/trace-scrub'

// Required, not imported: the preload patches `require`, which is how Next loads it.
const http = createRequire(import.meta.url)('node:http') as typeof Http

if (process.env.SCRUB === 'on') scrubTraces()

const server = http.createServer((request, response) => {
  response.statusCode = request.url!.startsWith('/u/') ? 500 : 200
  response.end('ok')
})
server.listen(0)
await once(server, 'listening')
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

// The server span of each, and the client span of the call.
await (await fetch(`${origin}/user/pandafan?q=secretwords`)).text()
await (await fetch(`${origin}/api/multi/user/pandafan/m/plants/r/u_mossfan`)).text()
await new Promise((resolve) => {
  http.get(`${origin}/u/pandafan/r/u_mossfan`, (response) => response.resume().on('end', resolve))
})

server.closeAllConnections()
server.close()
