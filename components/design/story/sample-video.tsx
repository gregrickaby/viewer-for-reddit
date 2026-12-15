import { SAMPLE_CAPTIONS, sampleVideo, type RatioKey } from '@/components/design/story/sample-media'

/**
 * A plain video for the card's player slot: native controls, muted, no autoplay. It stands in
 * for the real player, whose controls the design doesn't copy. With `lazy`, for a post behind
 * the NSFW gate, it has no poster and loads nothing until played, as the card's `player` rule
 * asks.
 */
export function SampleVideo({ lazy = false, ratio }: { lazy?: boolean; ratio: RatioKey }) {
  const { poster, src } = sampleVideo(ratio)
  return (
    <video
      controls
      muted
      playsInline
      poster={lazy ? undefined : poster}
      preload={lazy ? 'none' : 'metadata'}
    >
      <source src={src} type="video/webm" />
      <track kind="captions" label="English" src={SAMPLE_CAPTIONS} srcLang="en" />
    </video>
  )
}
