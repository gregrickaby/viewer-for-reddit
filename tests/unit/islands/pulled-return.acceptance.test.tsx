// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PullRequest } from '@/app/actions/pull'
import { pullRead } from '@/lib/browser/pull-refresh'

const loadPulled = vi.fn()
vi.mock('@/app/actions/pull', () => ({ loadPulled }))

const { Pulled } = await import('@/components/islands/pulled')

afterEach(cleanup)

// Each test reads its own post: what the browser keeps lives as long as the module does.
const post = (id: string): PullRequest => ({ type: 'thread', id, focus: null, search: {} })

async function pull(title: string) {
  loadPulled.mockResolvedValue({ ok: true, data: <h2>{title}</h2> })
  const read = await pullRead(false)!()
  act(() => read.apply())
}

const titles = () => screen.queryAllByRole('heading').map((heading) => heading.textContent)

describe('coming back to a section that was pulled', () => {
  it('still shows what the pull drew', async () => {
    const children = <h2>Server</h2>
    const request = post('pulledkept')
    const ui = <Pulled request={request}>{children}</Pulled>
    render(ui)
    await pull('Pulled')

    cleanup()
    render(ui)
    expect(titles()).toEqual(['Pulled'])

    cleanup()
    render(ui)
    expect(titles()).toEqual(['Pulled'])
  })

  it('shows a newer server render instead, and keeps to it', async () => {
    const request = post('pulledreplaced')
    const old = <Pulled request={request}>{<h2>Server</h2>}</Pulled>
    const newer = <Pulled request={request}>{<h2>Newer server</h2>}</Pulled>
    render(old)
    await pull('Pulled')

    cleanup()
    render(old)
    expect(titles()).toEqual(['Pulled'])

    cleanup()
    render(newer)
    expect(titles()).toEqual(['Newer server'])

    cleanup()
    render(newer)
    expect(titles()).toEqual(['Newer server'])
  })
})
