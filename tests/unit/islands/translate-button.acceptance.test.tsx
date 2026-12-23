// @vitest-environment happy-dom

import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TranslateButton as TranslateButtonType } from '@/components/islands/translate-button'
import { RedditHtml } from '@/components/reddit-html'
import type { SafeHtml } from '@/lib/view-models'

vi.mock('@/lib/browser/toasts', () => ({ toast: vi.fn() }))
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn: vi.fn() } } }))

let TranslateButton: typeof TranslateButtonType

/** Stands in for the viewport: `nearViewport` reports every watched element as near. */
const observers: { callback: IntersectionObserverCallback; targets: Set<Element> }[] = []
class FakeObserver {
  targets = new Set<Element>()
  constructor(callback: IntersectionObserverCallback) {
    observers.push({ callback, targets: this.targets })
  }
  observe(target: Element) {
    this.targets.add(target)
  }
  unobserve(target: Element) {
    this.targets.delete(target)
  }
  disconnect() {
    this.targets.clear()
  }
}

async function nearViewport() {
  await act(async () => {
    for (const { callback, targets } of observers) {
      const entries = [...targets].map(
        (target) => ({ isIntersecting: true, target }) as unknown as IntersectionObserverEntry,
      )
      if (entries.length > 0) callback(entries, {} as IntersectionObserver)
    }
  })
}

beforeEach(async () => {
  vi.resetModules()
  ;({ TranslateButton } = await import('@/components/islands/translate-button'))
  observers.length = 0
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal('navigator', { ...navigator, language: 'en-US', languages: ['en-US'] })
  vi.stubGlobal('LanguageDetector', {
    availability: async () => 'available',
    create: async () => ({
      detect: async () => [{ detectedLanguage: 'es', confidence: 0.98 }],
    }),
  })
  vi.stubGlobal('Translator', {
    availability: async () => 'available',
    create: async () => ({ translate: async (text: string) => `[${text}]` }),
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const LONG_BODY = '¿Dónde está la biblioteca? Mira este mapa para llegar.'

function Post({ title, body }: { title: string; body: string }) {
  return (
    <article>
      <h1 data-translate="">{title}</h1>
      <RedditHtml html={`<p>${body}</p>` as SafeHtml} translatable />
      <TranslateButton fullname="t3_post" />
    </article>
  )
}

describe('TranslateButton when the text changes', () => {
  it('offers Translate when an edit makes a short body long enough to check', async () => {
    const view = render(<Post body="Hola" title="Ayuda" />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
    const heading = screen.getByRole('heading')

    await act(async () => view.rerender(<Post body={LONG_BODY} title="Ayuda" />))
    await nearViewport()

    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
    expect(screen.getByRole('heading')).toBe(heading)
  })

  it('offers Translate when a live update adds text to the page without a redraw', async () => {
    render(
      <article>
        <h1 data-translate="">Ayuda</h1>
        <div data-testid="body" />
        <TranslateButton fullname="t3_live" />
      </article>,
    )
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()

    await act(async () => {
      const region = document.createElement('div')
      region.setAttribute('data-translate', '')
      region.textContent = LONG_BODY
      screen.getByTestId('body').append(region)
    })
    await nearViewport()

    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  it('puts a translated title back when the body was edited while the page was hidden', async () => {
    const page = (mode: 'visible' | 'hidden', body: string) => (
      <Activity mode={mode}>
        <Post body={body} title="Una pregunta sobre libros" />
      </Activity>
    )
    const view = render(page('visible', LONG_BODY))
    await nearViewport()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Translate' })))
    const heading = screen.getByRole('heading')
    expect(heading.textContent).toBe('[Una pregunta sobre libros]')

    const edited = 'He encontrado la biblioteca, gracias a todos.'
    await act(async () => view.rerender(page('hidden', LONG_BODY)))
    await act(async () => view.rerender(page('hidden', edited)))
    await act(async () => view.rerender(page('visible', edited)))
    await nearViewport()

    expect(heading.textContent).toBe('Una pregunta sobre libros')
    expect(view.container.querySelector('p')!.textContent).toBe(edited)
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })
})
