/** A picture the full-screen viewer can open. */
interface LinkedPicture {
  alt: string
  height: number
  src: string
  width: number
}

/**
 * The attributes that mark a link as a picture for the full-screen viewer, with the full-size
 * file it opens. The link's own `href` stays where it goes without JavaScript.
 */
export function pictureAttributes(picture: LinkedPicture, caption?: string) {
  return {
    'aria-haspopup': 'dialog' as const,
    'data-alt': picture.alt,
    'data-caption': caption,
    'data-height': picture.height,
    'data-picture': '',
    'data-src': picture.src,
    'data-width': picture.width,
  }
}
