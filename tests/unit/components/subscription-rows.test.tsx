// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { html, multiView, subredditView } from '@/tests/helpers/views'

vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))

const { SubscriptionRows } = await import('@/components/subscriptions/subscription-rows')

afterEach(cleanup)

const community = subredditView({
  name: 'pics',
  fullname: 't5_pics',
  href: '/r/pics',
  subscribers: 1234,
  nsfw: true,
  description: html('<p>Pictures &amp; more</p>'),
})
const person = subredditView({
  name: 'spez',
  fullname: 't5_u_spez',
  href: '/user/spez',
  kind: 'user',
  subscribers: null,
  description: null,
})

describe('SubscriptionRows', () => {
  it('draws each row with its name, details, description and link', () => {
    const { container } = render(<SubscriptionRows items={[community]} multis={undefined} />)
    const row = container.querySelector('li')!
    expect(row.querySelector('a')!.getAttribute('href')).toBe('/r/pics')
    expect(row.textContent).toContain('r/pics')
    expect(row.textContent).toContain('1.2K members · NSFW')
    expect(row.textContent).toContain('Pictures & more')
  })

  it('offers "+ Multi" on communities only, and only when the feeds loaded', () => {
    const items = [community, person]
    const { container, rerender } = render(
      <SubscriptionRows items={items} multis={[multiView()]} />,
    )
    const [first, second] = [...container.querySelectorAll('li')].filter((li) =>
      li.querySelector('a'),
    )
    expect(first!.textContent).toContain('+ Multi')
    expect(second!.textContent).not.toContain('+ Multi')
    expect(second!.textContent).toContain('u/spez')
    expect(second!.textContent).toContain('Following')

    rerender(<SubscriptionRows items={items} multis={undefined} />)
    expect(container.textContent).not.toContain('+ Multi')
  })

  it('draws "+ Multi" at the height of the Joined button beside it', () => {
    const { container } = render(<SubscriptionRows items={[community]} multis={[multiView()]} />)
    const multi = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('+ Multi'),
    )!
    const joined = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Joined'),
    )!
    expect(multi.className).toBe(joined.className)
  })

  it('leaves out the details line when there is nothing to say', () => {
    const { container } = render(<SubscriptionRows items={[person]} multis={undefined} />)
    expect(container.textContent).not.toContain('members')
    expect(container.textContent).not.toContain('NSFW')
  })
})

describe('an NSFW community under the blur setting', () => {
  it('has its picture blurred', async () => {
    const items = [subredditView({ nsfw: true, icon: 'https://i.redd.it/a.png' })]
    const { container } = render(<SubscriptionRows blurNsfw items={items} multis={undefined} />)
    expect(container.querySelector('.blurred img')).not.toBeNull()
  })
})
