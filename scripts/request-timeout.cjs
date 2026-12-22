/*
 * Preloaded by `npm start`. Node gives a whole request 5 minutes and `next start` leaves that,
 * which cuts off a large video on a slow line. This matches the send to storage
 * (`UPLOAD_TIMEOUT_MS` in lib/reddit/uploads.ts).
 */
const { Server } = process.getBuiltinModule('node:http')

const REQUEST_TIMEOUT_MS = 10 * 60_000
const listen = Server.prototype.listen

Server.prototype.listen = function (...args) {
  this.requestTimeout = REQUEST_TIMEOUT_MS
  return listen.apply(this, args)
}
