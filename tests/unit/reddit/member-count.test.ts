import { describe, expect, it } from 'vitest'

const { memberCountLabel } = await import('@/lib/reddit/member-count')

describe('memberCountLabel', () => {
  it.each([
    [[], '0 communities'],
    [['pics'], '1 community'],
    [['pics', 'aww'], '2 communities'],
    [['u_fern'], '1 person'],
    [['u_fern', 'u_moss'], '2 people'],
    [['pics', 'u_fern'], '2 communities and people'],
    [Array.from({ length: 1200 }, (_, index) => `sub${index}`), '1.2K communities'],
  ])('counts %j', (members, label) => {
    expect(memberCountLabel(members)).toBe(label)
  })
})
