'use client'

import { useContext, useRef, useState, type ReactNode } from 'react'

import { pollPostMedia } from '@/app/actions/thread-live'
import { MediaProcessing } from '@/components/design/post/media-processing'
import { usePolling } from '@/components/islands/hooks/use-polling'
import { WatchContext } from '@/components/islands/live-thread'
import { MEDIA_WAITS } from '@/components/islands/media-tries'

/**
 * A post's media while Reddit processes it: it asks a few times, further apart each time, then
 * leaves the post's link as it is. On a watched thread the thread's own polls bring the media.
 */
export function PendingMedia({ id, kind }: { id: string; kind: 'gallery' | 'video' }) {
  const watch = useContext(WatchContext)
  const watched = Boolean(
    watch?.awaitsMedia && watch.watching && !watch.paused && !watch.gaveUp && !watch.signedOut,
  )
  const [own, setOwn] = useState<ReactNode>(null)
  const [over, setOver] = useState(false)
  const tries = useRef(0)
  const node = own ?? watch?.media ?? null
  const done = node !== null || over || Boolean(watch?.mediaOver)

  const unreachable = usePolling(
    async () => {
      tries.current += 1
      const last = tries.current >= MEDIA_WAITS.length
      let result
      try {
        result = await pollPostMedia({ id })
      } catch (error) {
        if (last) setOver(true)
        throw error
      }
      if (result.ok && result.data.node) {
        setOwn(result.data.node)
        return 'stop'
      }
      const ended = result.ok ? !result.data.pending : result.error.code === 'SIGNED_OUT'
      if (ended || last) {
        setOver(true)
        return 'stop'
      }
      return result.ok ? 'continue' : 'fail'
    },
    !done && !watched,
    () => MEDIA_WAITS[tries.current] ?? MEDIA_WAITS.at(-1)!,
  )

  if (node === null && (done || unreachable)) return null
  return <MediaProcessing kind={kind}>{node}</MediaProcessing>
}
