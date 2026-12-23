'use client'

import { useEffect } from 'react'

import { learnReader } from '@/lib/browser/reader'

/**
 * Reloads this tab when another one signs out or switches accounts.
 *
 * @summary tells the other tabs who is reading
 */
export function ReaderWatch({ at, reader }: { at: number; reader: string }) {
  useEffect(() => learnReader(reader, at), [at, reader])
  return null
}
