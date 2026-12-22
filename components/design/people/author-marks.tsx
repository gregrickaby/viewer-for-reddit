import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Icon } from '@/components/design/ui/icon'

import styles from './author-marks.module.css'

/** A flair as the post card and the comment draw it: its parts in order, and its colors. */
export interface FlairProps {
  /** The flair in order, with the community's emoji as pictures. */
  parts: ({ kind: 'text'; text: string } | { kind: 'emoji'; name: string; src: string })[]
  /** The pill's color in both themes, or null for the neutral pill. */
  backgroundColor: string | null
  /** Picks black (`dark`) or white (`light`) text on a pill with a color. */
  textColor: 'light' | 'dark'
  /** Makes the pill a link, such as to the community's posts with this flair. */
  href?: string
}

/** A flair's text, with the community's emoji as pictures. */
export function FlairParts({ parts }: Pick<FlairProps, 'parts'>) {
  return parts.map((part, index) =>
    part.kind === 'emoji' ? (
      <Image
        alt={`:${part.name}:`}
        className={styles.flairEmoji}
        height={16}
        key={index}
        src={part.src}
        unoptimized
        width={16}
      />
    ) : (
      part.text
    ),
  )
}

const DISTINGUISHED = {
  admin: { icon: 'admin-filled', text: 'ADMIN' },
  moderator: { icon: 'mod-filled', text: 'MOD' },
} as const

/**
 * reddit.com's flair pill: 16px high, 12px/16px. It sets no margins: the card or comment that
 * holds it places it, and finds it by `data-flair` (`data-alone` when no title sits above it).
 * With a `backgroundColor` it is that color in both themes and `textColor` picks the text;
 * without one the pill is neutral gray and the text follows the theme. A long flair is cut with
 * an ellipsis by the style. With an `href` the pill is a link.
 */
export function Flair({ alone = false, flair }: { alone?: boolean; flair: FlairProps }) {
  const tone = flair.backgroundColor
    ? flair.textColor === 'dark'
      ? styles.flairDark
      : styles.flairLight
    : ''
  const props = {
    className: `${styles.flair} ${tone}`,
    'data-alone': alone || undefined,
    'data-flair': '',
    'data-plain': !flair.backgroundColor || undefined,
    style: flair.backgroundColor ? { backgroundColor: flair.backgroundColor } : undefined,
  }
  return flair.href ? (
    <Link {...props} href={flair.href as Route} prefetch={false}>
      <FlairParts parts={flair.parts} />
    </Link>
  ) : (
    <p {...props}>
      <FlairParts parts={flair.parts} />
    </p>
  )
}

/**
 * The MOD or ADMIN mark: a 12px icon and the label, named by text and not by color. The holder
 * places it and can hide its text through `data-mark-text`.
 */
export function DistinguishedMark({
  distinguished,
  noun,
}: {
  distinguished: 'moderator' | 'admin'
  /** What was distinguished, such as `Post` or `Comment`, for the accessible name. */
  noun: string
}) {
  const mark = DISTINGUISHED[distinguished]
  return (
    <span
      aria-label={`${noun} distinguished by ${distinguished}`}
      className={`${styles.distinguished} ${
        distinguished === 'admin' ? styles.admin : styles.moderator
      }`}
      data-mark=""
      role="img"
    >
      <Icon name={mark.icon} size={12} />
      <span data-mark-text="">{mark.text}</span>
    </span>
  )
}
