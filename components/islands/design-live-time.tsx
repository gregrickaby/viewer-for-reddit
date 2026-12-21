'use client'

import { designTimeAgo } from '@/lib/design-format'

import { useLiveNow } from './live-time'

/** The redesign's relative time ("3 hr. ago") that keeps counting after the server rendered it. */
export function DesignLiveTime({ utc, now }: { utc: number; now: number }) {
  return designTimeAgo(utc, useLiveNow(now))
}
