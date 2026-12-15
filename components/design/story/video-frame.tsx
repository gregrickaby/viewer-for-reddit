import type { ReactNode } from 'react'

import { ratioOf, sampleVideo, type RatioKey } from '@/components/design/story/sample-media'

import styles from './video-frame.module.css'

interface VideoFrameProps {
  children: ReactNode
  /** The most it grows tall, as the feed caps a post's media. */
  maxHeight?: number
  ratio: RatioKey
  /** The most it grows wide, in pixels. It shrinks to fit a narrower page. */
  width: number
}

/** A box in a clip's shape for a story to put a player or still controls in. */
export function VideoFrame({ children, maxHeight, ratio, width }: VideoFrameProps) {
  const { height, width: shapeWidth } = ratioOf(ratio)
  return (
    <div
      className={styles.frame}
      data-frame
      style={{ aspectRatio: `${shapeWidth} / ${height}`, maxHeight, maxWidth: width }}
    >
      {children}
    </div>
  )
}

/** A still picture from a sample clip, to put controls over. */
export function Still({ ratio }: { ratio: RatioKey }) {
  // oxlint-disable-next-line nextjs/no-img-element -- a plain still from a local sample clip
  return <img alt="" className={styles.still} src={sampleVideo(ratio).poster} />
}
