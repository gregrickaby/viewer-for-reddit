/** A neutral local picture for stories, so none of them load an image from the network. */
export const TEST_PICTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#8ba2ad"/><circle cx="24" cy="24" r="12" fill="#eef1f3"/></svg>',
  )
