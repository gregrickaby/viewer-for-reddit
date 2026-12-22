// @vitest-environment happy-dom
import { useRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { lazyPart, useLazyPart, type LazyPart } from '@/components/design/media/lazy-part'

afterEach(cleanup)

function Harness({ part }: { part: LazyPart<string> }) {
  const video = useRef<HTMLVideoElement>(null)
  const [loaded, failed] = useLazyPart(part, video)
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- no file plays here */}
      <video data-testid="video" ref={video} />
      <p>{loaded ?? (failed ? 'failed' : 'loading')}</p>
    </>
  )
}

describe('useLazyPart', () => {
  it.each([
    ['the browser is back online', () => window.dispatchEvent(new Event('online'))],
    ['Play is pressed', () => fireEvent.play(screen.getByTestId('video'))],
    ['the video is tapped', () => fireEvent.pointerDown(screen.getByTestId('video'))],
  ])('fetches a part that failed again once %s', async (_, happens) => {
    const importer = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue('here')
    render(<Harness part={lazyPart(importer)} />)
    await screen.findByText('failed')
    await act(async () => {
      happens()
    })
    expect(screen.getByText('here')).toBeTruthy()
  })
})
