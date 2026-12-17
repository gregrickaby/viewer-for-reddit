/*
 * The real photos and videos the post card stories use. Files live in `story/media/` and are
 * named by what they are:
 *   image-<ratio>.jpg   a photo in that shape, such as image-9-16.jpg
 *   video-<ratio>.webm  a clip in that shape (VP9, no sound)
 *   poster-<ratio>.jpg  a still from that clip
 *   avatar-<n>.jpg      a community picture, a square
 *   thumb-<n>.jpg       a link post's thumbnail, 260x200 (twice the 130x100 it draws at)
 *   blurred-<file>.jpg  a 64px-wide blurred copy of an image, poster or thumbnail, for the NSFW cover
 */
const files = import.meta.glob('./media/*.{jpg,webm,vtt}', {
  eager: true,
  import: 'default',
  query: '?url',
}) as Record<string, string | { src: string }>

function file(name: string) {
  const url = files[`./media/${name}`]
  if (!url) throw new Error(`The story needs components/design/story/media/${name}`)
  return typeof url === 'string' ? url : url.src
}

const PUG = 'A pug wrapped in a striped blanket, sitting on a forest path'
const JELLYFISH = 'An orange jellyfish drifting in deep blue water'
const PUPPY = 'A black puppy looking up from a wooden deck'
const FJORD = 'A fjord seen from a cliff top, with hikers on the rock below'

/** The shapes the card stories show, tallest first, and what each sample shows. */
export const RATIOS = [
  {
    key: '9-16',
    label: '9:16',
    width: 9,
    height: 16,
    alt: PUG,
    subject: 'Pug in a blanket',
    video: 'Frozen waterfall',
  },
  {
    key: '2-3',
    label: '2:3',
    width: 2,
    height: 3,
    alt: JELLYFISH,
    subject: 'Orange jellyfish',
    video: 'Frozen waterfall',
  },
  {
    key: '3-4',
    label: '3:4',
    width: 3,
    height: 4,
    alt: PUPPY,
    subject: 'Black puppy',
    video: 'Frozen waterfall',
  },
  {
    key: '4-5',
    label: '4:5',
    width: 4,
    height: 5,
    alt: PUG,
    subject: 'Pug in a blanket',
    video: 'Frozen waterfall',
  },
  {
    key: '1-1',
    label: '1:1',
    width: 1,
    height: 1,
    alt: JELLYFISH,
    subject: 'Orange jellyfish',
    video: 'Bumblebee on flowers',
  },
  {
    key: '4-3',
    label: '4:3',
    width: 4,
    height: 3,
    alt: PUPPY,
    subject: 'Black puppy',
    video: 'Bumblebee on flowers',
  },
  {
    key: '3-2',
    label: '3:2',
    width: 3,
    height: 2,
    alt: FJORD,
    subject: 'Fjord from a cliff',
    video: 'Bumblebee on flowers',
  },
  {
    key: '16-9',
    label: '16:9',
    width: 16,
    height: 9,
    alt: FJORD,
    subject: 'Fjord from a cliff',
    video: 'Bumblebee on flowers',
  },
  {
    key: '21-9',
    label: '21:9',
    width: 21,
    height: 9,
    alt: FJORD,
    subject: 'Fjord from a cliff',
    video: 'Bumblebee on flowers',
  },
  {
    key: '1-3',
    label: '1:3',
    width: 1,
    height: 3,
    alt: PUG,
    subject: 'Pug in a blanket',
    video: 'Frozen waterfall',
  },
  {
    key: '4-1',
    label: '4:1',
    width: 4,
    height: 1,
    alt: FJORD,
    subject: 'Fjord from a cliff',
    video: 'Bumblebee on flowers',
  },
] as const

export type RatioKey = (typeof RATIOS)[number]['key']

export function ratioOf(key: RatioKey) {
  return RATIOS.find((ratio) => ratio.key === key)!
}

/** A photo in the given shape, ready for the card's `image` prop. */
export function sampleImage(key: RatioKey) {
  const { alt, height, width } = ratioOf(key)
  return {
    alt,
    blurred: file(`blurred-image-${key}.jpg`),
    height,
    src: file(`image-${key}.jpg`),
    width,
  }
}

/** YouTube's own still of Big Buck Bunny, the video the YouTube embed stories play, and its blurred copy. */
export function sampleBigBuckBunny() {
  return {
    blurred: file('blurred-embed-big-buck-bunny.jpg'),
    height: 9,
    src: file('embed-big-buck-bunny.jpg'),
    width: 16,
  }
}

/** A 64px-wide blurred copy of the Redgifs clip's poster (`REDGIFS.poster`), for the NSFW cover, so the sharp poster stays remote. */
export function sampleRedgifsBlurred() {
  return file('blurred-embed-redgifs.jpg')
}

/** A clip in the given shape: its poster, a blurred copy of the poster, and its source. */
export function sampleVideo(key: RatioKey) {
  const { height, width } = ratioOf(key)
  return {
    blurred: file(`blurred-poster-${key}.jpg`),
    height,
    poster: file(`poster-${key}.jpg`),
    src: file(`video-${key}.webm`),
    width,
  }
}

/** A community's picture. */
export function sampleAvatar(n: number) {
  return file(`avatar-${n}.jpg`)
}

/** A link post's thumbnail. */
export function sampleThumbnail(n: number) {
  return file(`thumb-${n}.jpg`)
}

/** The blurred copy of a link post's thumbnail. */
export function sampleThumbnailBlurred(n: number) {
  return file(`blurred-thumb-${n}.jpg`)
}

/** The captions file every sample clip points at. */
export const SAMPLE_CAPTIONS = file('captions.vtt')

/** A captions file with one cue per word, the spoken word underlined: two lines, then a short one. */
export const SAMPLE_WORD_CAPTIONS = file('captions-words.vtt')

/** An address with no file behind it, as a video without captions has. */
export const MISSING_CAPTIONS = `${SAMPLE_CAPTIONS}.missing`
