// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PostingRules } from '@/components/design/community/posting-rules'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('PostingRules', () => {
  it('draws two rules that share a name', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<PostingRules name="pics" rules={[{ name: 'Be kind' }, { name: 'Be kind' }]} />)
    expect(screen.getAllByText('Be kind')).toHaveLength(2)
    expect(error).not.toHaveBeenCalled()
  })
})
