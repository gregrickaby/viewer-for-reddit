/**
 * A URL path as its plainest spelling: percent escapes decoded (however many times over),
 * one slash between segments, dot segments resolved, and lower case. For checking where an
 * address leads; never link or fetch the result.
 */
export function plainPath(pathname: string): string {
  // `%25252F` loses one layer a pass, so the layers go first: a long one costs one pass, not many.
  let path = pathname.replace(/%(?:25)+/g, '%')
  let before: string
  do {
    before = path
    path = path.replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
  } while (path !== before)
  const slashes = path.replace(/[/\\]+/g, '/')
  return new URL(`https://path.invalid${slashes}`).pathname.toLowerCase()
}
