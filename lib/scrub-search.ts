/*
 * Takes the words a reader searched for out of addresses before they go to Datadog. It works on
 * text rather than a parsed URL, since error messages and stacks hold addresses too. Every `q`
 * goes, whatever the path: search and the communities filter both use it.
 */

/** `?q=` or `&q=` as written, including in HTML and JSON escaped text. */
const PLAIN = /((?:[?&]|&amp;|\\u0026)q=)[^&#\s"<>\\]+/gi

/*
 * The same inside another address, such as `?next=%2Fsearch%3Fq%3Dcats`, encoded once or more.
 * The value ends at an `&` or `#` encoded as many times as its delimiter.
 */
const ENCODED = /(%((?:25)*)(?:3F|26)q(?:=|%\2(?:3D)))(?:(?!%\2(?:26|23))[^&#\s"<>\\])+/gi

export function scrubSearch(text: string): string {
  return text.replace(PLAIN, '$1redacted').replace(ENCODED, '$1redacted')
}

/** Runs `scrubSearch` over every string in an event, in place. */
export function scrubStrings(value: object): void {
  const fields = value as Record<string, unknown>
  for (const [key, field] of Object.entries(fields)) {
    if (typeof field === 'string') fields[key] = scrubSearch(field)
    else if (typeof field === 'object' && field !== null) scrubStrings(field)
  }
}
