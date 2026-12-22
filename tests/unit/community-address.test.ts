import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

const { communityTitle, isJoinedAddress } = await import('@/lib/community-address')
const { addressName } = await import('@/lib/format')

describe('addressName', () => {
  it('reads an encoded plus as a plus, and leaves a broken escape as it is', () => {
    expect(addressName('pics%2Baww')).toBe('pics+aww')
    expect(addressName('pics+aww')).toBe('pics+aww')
    expect(addressName('100%')).toBe('100%')
  })
})

describe('isJoinedAddress', () => {
  it('is true only with a plus', () => {
    expect(isJoinedAddress('pics+aww')).toBe(true)
    expect(isJoinedAddress('pics')).toBe(false)
  })
})

describe('communityTitle', () => {
  it('names one community, lower-casing only Popular and All', () => {
    expect(communityTitle('reactjs')).toBe('r/reactjs')
    expect(communityTitle('Popular')).toBe('r/popular')
  })

  it('names each of several communities once', () => {
    expect(communityTitle('pics+aww')).toBe('r/pics + r/aww')
    expect(communityTitle('pics+Pics+aww')).toBe('r/pics + r/aww')
  })

  it('gives a plain title to a joined address with a bad part', () => {
    expect(communityTitle('pics++aww')).toBe('Communities')
    expect(communityTitle('pics+../aww')).toBe('Communities')
  })
})
