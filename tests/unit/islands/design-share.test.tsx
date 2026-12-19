// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.fn()
vi.mock('@/lib/toasts', () => ({ toast }))

const { DesignShare } = await import('@/components/islands/design-share')

const press = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Share' })))

beforeEach(() => toast.mockClear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DesignShare', () => {
  it('is a button named Share', () => {
    render(<DesignShare permalink="/r/pics/comments/abc/x" title="A post" />)
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy()
  })

  it('opens the share sheet with the post address and title', async () => {
    const share = vi.fn(async () => {})
    vi.stubGlobal('navigator', { share })
    render(<DesignShare permalink="/r/pics/comments/abc/x" title="A post" />)
    await press()
    expect(share).toHaveBeenCalledWith({
      title: 'A post',
      url: `${location.origin}/r/pics/comments/abc/x`,
    })
    expect(toast).not.toHaveBeenCalled()
  })

  it('says nothing when the reader closes the share sheet', async () => {
    const share = vi.fn(async () => {
      throw new DOMException('closed', 'AbortError')
    })
    vi.stubGlobal('navigator', { share })
    render(<DesignShare permalink="/r/pics/comments/abc/x" title="A post" />)
    await press()
    expect(toast).not.toHaveBeenCalled()
  })

  it('copies the link when the device has no share sheet', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<DesignShare permalink="/r/pics/comments/abc/x" title="A post" />)
    await press()
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/r/pics/comments/abc/x`)
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Link copied' })
  })

  it('says so when the link cannot be copied', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn(async () => {
          throw new Error('denied')
        }),
      },
    })
    render(<DesignShare permalink="/r/pics/comments/abc/x" title="A post" />)
    await press()
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: "Couldn't share this post." })
  })
})
