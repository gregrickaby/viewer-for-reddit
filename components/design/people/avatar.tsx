import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Icon } from '@/components/design/ui/icon'

import styles from './avatar.module.css'

type AvatarSize = 16 | 24 | 32 | 40 | 48

interface AvatarBaseProps {
  /** Compact feed rows use 16, feed rows 24, comments 32, list rows 40, profiles 48. */
  size: AvatarSize
  /** The picture. Without one, a person icon fills the circle. */
  src?: string | null
  /**
   * Describes the picture. Leave it empty when the name is written next to the avatar. Required
   * with `href`, where it is the link's accessible name.
   */
  alt?: string
  /** Makes the avatar a link, such as to a profile. */
  href?: string
  /** Blurs the picture, for an NSFW account or community under the reader's blur setting. */
  blurred?: boolean
}

type AvatarProps = AvatarBaseProps & ({ href?: undefined } | { href: string; alt: string })

/** Even pixel size for the fallback icon, about 5/8 of the circle. */
export function getFallbackIconSize(size: AvatarSize): number {
  return Math.round((size * 0.625) / 2) * 2
}

/**
 * A redditor's or community's picture cropped to a circle. It shows a person icon when there
 * is no picture.
 *
 * @summary a circular picture with a person icon when there is no picture
 */
export function Avatar({ alt = '', blurred = false, href, size, src }: AvatarProps) {
  const picture = src ? (
    <Image alt={alt} className={styles.picture} height={size} src={src} unoptimized width={size} />
  ) : null
  const content = picture ? (
    // Clipped on its own span: a link's tap area reaches past the circle.
    blurred ? (
      <span className={styles.blurred}>{picture}</span>
    ) : (
      picture
    )
  ) : (
    <Icon name="you-filled" size={getFallbackIconSize(size)} title={alt || undefined} />
  )
  const box = { width: size, height: size }
  if (href) {
    return (
      <Link className={styles.avatar} href={href as Route} style={box}>
        {content}
      </Link>
    )
  }
  return (
    <span className={styles.avatar} style={box}>
      {content}
    </span>
  )
}
