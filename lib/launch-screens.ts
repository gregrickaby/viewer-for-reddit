/** The page color behind everything, light and dark (`--surface-page` in redesign-tokens.css). */
export const PAGE_COLORS = { light: '#ffffff', dark: '#0e1113' } as const

/*
 * Screen sizes in points and the pixels per point, from the screen size table of Apple's Human
 * Interface Guidelines (Layout, as of March 2026) and Apple's iPad Pro specs for the two M4 and
 * later sizes.
 */
const IPHONES = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
] as const

const IPADS = [
  [1032, 1376, 2],
  [1024, 1366, 2],
  [834, 1210, 2],
  [834, 1194, 2],
  [834, 1112, 2],
  [820, 1180, 2],
  [810, 1080, 2],
  [768, 1024, 2],
  [744, 1133, 2],
] as const

interface LaunchScreen {
  url: string
  /** The media query iOS picks the picture by. */
  media: string
  /** The picture's size in pixels. */
  width: number
  height: number
  ratio: number
  theme: keyof typeof PAGE_COLORS
}

function screensOf(
  [w, h, ratio]: readonly [number, number, number],
  orientation: 'portrait' | 'landscape',
): LaunchScreen[] {
  const [width, height] =
    orientation === 'portrait' ? [w * ratio, h * ratio] : [h * ratio, w * ratio]
  return (['light', 'dark'] as const).map((theme) => ({
    url: `/icons/launch/${width}x${height}-${theme}.png`,
    // `device-width` stays the portrait width when an iPad is turned.
    media: `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: ${orientation}) and (prefers-color-scheme: ${theme})`,
    width,
    height,
    ratio,
    theme,
  }))
}

/** iPhones open upright; iPads either way. */
export const LAUNCH_SCREENS: readonly LaunchScreen[] = [
  ...[...IPHONES, ...IPADS].flatMap((size) => screensOf(size, 'portrait')),
  ...IPADS.flatMap((size) => screensOf(size, 'landscape')),
]
