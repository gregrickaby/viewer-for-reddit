/** The `sizes` of each card picture, so the browser picks a file from its `srcSet`. */
export const CARD_SIZES = {
  /** A feed card: the column is at most 620px, less the card's 16px sides. */
  feed: '(min-width: 620px) 588px, calc(100vw - 32px)',
  /** The post's own page: the column is at most 48rem, less its padding and the card's. */
  post: '(min-width: 768px) 688px, (min-width: 640px) calc(100vw - 80px), calc(100vw - 56px)',
  /** A link's thumbnail: wide enough for a 16:9 picture cropped to the box's height. */
  thumbnail: '(min-width: 768px) 178px, 156px',
}
