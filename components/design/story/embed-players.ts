import type { EmbedPlayer } from '@/components/design/post/embed-preview'

/** The sandbox and `allow` list the app gives every embed (`lib/media/providers/shared.ts`). */
const SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups'
const ALLOW = 'autoplay; encrypted-media; picture-in-picture; fullscreen'

/**
 * Blender's Big Buck Bunny, as the app builds a YouTube embed (`lib/media/providers/youtube.ts`):
 * the privacy-enhanced domain, autoplay (muted, so one tap plays on an iPhone) and inline. The covers stay local pictures, so nothing
 * is requested from YouTube until a tap loads the player.
 */
export const YOUTUBE = {
  /** YouTube is the only provider that draws its own badge. */
  badge: 'youtube' as const,
  href: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  label: 'Big Buck Bunny',
  player: {
    allow: ALLOW,
    sandbox: SANDBOX,
    src: 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?autoplay=1&mute=1&playsinline=1',
    title: 'Big Buck Bunny',
  } satisfies EmbedPlayer,
}

/**
 * A real Redgifs clip (portrait, 1080 by 1920), with the sandbox and `allow` list the app gives
 * every embed. The preview and the NSFW cover use the clip's own poster, so the player page
 * (`www.redgifs.com/ifr`) is not requested until a tap; the poster may be.
 */
export const REDGIFS = {
  /** Every provider but YouTube gets the play button of the Video preview. */
  badge: 'play' as const,
  poster: 'https://media.redgifs.com/SecondhandBrokenGar-poster.jpg',
  href: 'https://www.redgifs.com/watch/secondhandbrokengar',
  player: {
    allow: ALLOW,
    sandbox: SANDBOX,
    src: 'https://www.redgifs.com/ifr/secondhandbrokengar',
    title: 'Redgifs player',
  } satisfies EmbedPlayer,
}

/** A Spotify track and album and a SoundCloud track, as the app builds them, each with its player's fixed height. */
export const AUDIO = {
  spotifyTrack: {
    height: 152,
    href: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
    label: 'A Spotify track',
    player: {
      allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
      sandbox: SANDBOX,
      src: 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
      title: 'A Spotify track',
    } satisfies EmbedPlayer,
  },
  spotifyAlbum: {
    height: 352,
    href: 'https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv',
    label: 'A Spotify album',
    player: {
      allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture',
      sandbox: SANDBOX,
      src: 'https://open.spotify.com/embed/album/4LH4d3cOWNNsVw41Gqt2kv',
      title: 'A Spotify album',
    } satisfies EmbedPlayer,
  },
  soundcloud: {
    height: 166,
    href: 'https://soundcloud.com/artist/track-name',
    label: 'A SoundCloud track',
    player: {
      allow: 'autoplay',
      sandbox: SANDBOX,
      src: 'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartist%2Ftrack-name&auto_play=true',
      title: 'A SoundCloud track',
    } satisfies EmbedPlayer,
  },
}
