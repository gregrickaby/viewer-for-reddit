/*
 * Takes usernames and the words a reader searched for out of addresses before they go to Datadog.
 * It works on text rather than a parsed URL, since error messages and stacks hold addresses too.
 * Every `q` goes, whatever the path: search and the communities filter both use it. A name goes
 * from `/user/<name>`, `/u/<name>`, and the profile community `u_<name>`, plain or encoded inside
 * another address. A custom feed's name goes from `/m/<name>`
 * and `/multis/<name>`. Route patterns such as `/user/[username]` and `/m/[multi]` stay.
 */

/*
 * A searched value may hold backslashes, but stops before ones that escape what comes after it:
 * a quote or a `\uXXXX` in JSON text.
 */

/** `?q=` or `&q=` as written, including in HTML and JSON escaped text. */
const SEARCH = /((?:[?&]|&amp;|\\u0026)q=)(?:[^&#\s"<>\\]|\\+(?!["\\]|u[0-9a-f]{4}))+/gi

/*
 * The same inside another address, such as `?next=%2Fsearch%3Fq%3Dcats`, encoded once or more.
 * The value ends at an `&` or `#` encoded as many times as its delimiter.
 */
const ENCODED_SEARCH =
  /(%((?:25)*)(?:3F|26)q(?:=|%\2(?:3D)))(?:(?!%\2(?:26|23))(?:[^&#\s"<>\\]|\\+(?!["\\]|u[0-9a-f]{4})))+/gi

/** A custom feed's name, which the reader typed: `/m/<name>` or `/multis/<name>`. */
const FEED_PATH = /((?:\/|%(?:25)*2F)(?:m|multis)(?:\/|%(?:25)*2F))[\w-]+/gi

/** The name in `/user/<name>` or `/u/<name>`, its slashes written or encoded. */
const USER_PATH = /((?:\/|%(?:25)*2F)(?:user|u)(?:\/|%(?:25)*2F))[\w-]+/gi

/** The name in `u_<name>`, after a `/`, or after the `+` that joins communities. */
const PROFILE = /((?:[/+]|%(?:25)*2[BF])u_)[\w-]+/gi

/** `text` with usernames and searched words replaced by `redacted`. */
export function scrubText(text: string): string {
  return text
    .replace(SEARCH, '$1redacted')
    .replace(ENCODED_SEARCH, '$1redacted')
    .replace(FEED_PATH, '$1redacted')
    .replace(USER_PATH, '$1redacted')
    .replace(PROFILE, '$1redacted')
}

/** Runs `scrubText` over every string in an event, in place. */
export function scrubStrings(value: object): void {
  const fields = value as Record<string, unknown>
  for (const [key, field] of Object.entries(fields)) {
    if (typeof field === 'string') fields[key] = scrubText(field)
    else if (typeof field === 'object' && field !== null) scrubStrings(field)
  }
}
