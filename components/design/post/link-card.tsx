import type { CSSProperties } from 'react'

import { Icon, type IconName } from '@/components/design/ui/icon'
import { communityName, compactNumber, plural } from '@/lib/format'

/** The picture's size for each shape. */
export const LINK_CARD_SIZES = {
  square: { width: 1200, height: 1200 },
  wide: { width: 1200, height: 630 },
} as const

export type LinkCardShape = keyof typeof LINK_CARD_SIZES

/*
 * The card is drawn by `ImageResponse`, which reads no stylesheet or CSS variable, so the token
 * values are repeated here. Each is the dark value, since the card is dark in both themes.
 */
const TOKENS = {
  surface: '#0e1113', // --surface-page
  text: '#fff', // --text-on-dark
  scrim: '#0009', // --scrim
  videoFill: '#000', // --video-fill
  space5: 24, // --space-5
  space6: 32, // --space-6
  radiusPill: 999, // --radius-pill
}

/** The play button's circle: see-through white, which no token holds. */
const PLAY_FILL = '#fffc'

const fill: CSSProperties = {
  display: 'flex',
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
}

const round: CSSProperties = { borderRadius: TOKENS.radiusPill, objectFit: 'cover' }

function Count({ icon, label }: { icon: IconName; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: TOKENS.space5 }}>
      <Icon name={icon} size={48} />
      <span>{label}</span>
    </div>
  )
}

/**
 * The preview picture of a shared post, laid out like Reddit's own share card: the community and
 * this site's logo on top, votes and comments below, and the post's picture or title between
 * them. It draws with inline flexbox styles only, so `ImageResponse` can turn it into a PNG.
 *
 * @summary the preview picture of a shared post, as a square or a wide card
 */
export function LinkCard({
  community,
  communityIcon,
  isVideo,
  logo,
  numComments,
  picture,
  score,
  shape = 'square',
  title,
}: {
  /** The community's name, without `r/`. */
  community: string
  /** The community's picture as an address the renderer can read, or null to leave it out. */
  communityIcon: string | null
  /** Puts a play button over the picture. */
  isVideo: boolean
  /** This site's logo, shown top right. */
  logo: string
  /** How many comments the post has. */
  numComments: number
  /** The post's picture. Null shows the title instead. */
  picture: string | null
  /** The post's votes, or null while Reddit hides them, which shows a bullet as a post does. */
  score: number | null
  /** Square, or 1200x630. */
  shape?: LinkCardShape
  /** The post's title, shown when there is no picture. */
  title: string
}) {
  const size = LINK_CARD_SIZES[shape]
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: size.width,
        height: size.height,
        overflow: 'hidden',
        backgroundColor: TOKENS.surface,
        color: TOKENS.text,
        fontFamily: 'Reddit Sans',
        fontWeight: 700,
      }}
    >
      {picture === null ? (
        <div style={{ ...fill, alignItems: 'center', padding: '0 96px' }}>
          <div
            style={{
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: shape === 'wide' ? 3 : 7,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              width: '100%',
              wordBreak: 'break-word',
              fontSize: shape === 'wide' ? 64 : 80,
              lineHeight: 1.25,
            }}
          >
            {title}
          </div>
        </div>
      ) : (
        <div style={fill}>
          {/* oxlint-disable-next-line nextjs/no-img-element -- drawn into a PNG */}
          <img
            alt=""
            height={size.height}
            src={picture}
            style={{ objectFit: 'contain' }}
            width={size.width}
          />
        </div>
      )}

      {picture !== null && isVideo ? (
        <div data-testid="play" style={{ ...fill, alignItems: 'center', justifyContent: 'center' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 204,
              height: 204,
              borderRadius: TOKENS.radiusPill,
              backgroundColor: PLAY_FILL,
              color: TOKENS.videoFill,
            }}
          >
            <Icon name="play-filled" size={72} />
          </div>
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          alignItems: 'center',
          gap: TOKENS.space6,
          padding: TOKENS.space6,
          backgroundImage: `linear-gradient(${TOKENS.scrim}, #0000)`,
          fontSize: 54,
        }}
      >
        {communityIcon === null ? null : (
          // oxlint-disable-next-line nextjs/no-img-element -- drawn into a PNG
          <img alt="" height={136} src={communityIcon} style={round} width={136} />
        )}
        <div style={{ display: 'flex', flex: 1, minWidth: 0, height: 136, alignItems: 'center' }}>
          <div
            style={{
              display: 'block',
              width: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {communityName(community)}
          </div>
        </div>
        {/* oxlint-disable-next-line nextjs/no-img-element -- drawn into a PNG */}
        <img alt="" height={104} src={logo} width={104} />
      </div>

      <div
        style={{
          display: 'flex',
          position: 'absolute',
          left: TOKENS.space6,
          bottom: TOKENS.space6,
          height: 112,
          alignItems: 'center',
          gap: TOKENS.space6,
          padding: `0 ${TOKENS.space6}px`,
          borderRadius: TOKENS.radiusPill,
          backgroundColor: TOKENS.scrim,
          fontSize: 40,
        }}
      >
        <Count icon="upvote" label={score === null ? '•' : compactNumber(score)} />
        <Count icon="comment" label={plural(numComments, 'comment')} />
      </div>
    </div>
  )
}
