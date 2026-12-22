import 'server-only'

/** How long a sent post is remembered, so a repeat of it gets the same post back. */
const REPEAT_MS = 60_000
const sent = new Map<string, { username: string; request: Promise<unknown> }>()

/** Sends once: a second press or a retry of the same post joins the first. */
export function sendOnce<T>(username: string, post: unknown, send: () => Promise<T>): Promise<T> {
  const key = JSON.stringify([username, post])
  const earlier = sent.get(key)
  if (earlier) return earlier.request as Promise<T>
  const request = send()
  const entry = { username, request }
  sent.set(key, entry)
  // Only its own entry: after `forgetSentPosts` the key can hold a later send.
  const forget = () => {
    if (sent.get(key) === entry) sent.delete(key)
  }
  request.then(() => setTimeout(forget, REPEAT_MS).unref?.(), forget)
  return request
}

/** A writer who deleted a post can send the same one again. */
export function forgetSentPosts(username: string): void {
  for (const [key, entry] of sent) {
    if (entry.username === username) sent.delete(key)
  }
}
