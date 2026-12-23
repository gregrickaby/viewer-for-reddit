// @vitest-environment happy-dom

import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TranslateButton as TranslateButtonType } from '@/components/islands/translate-button'

const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
const warnLog = vi.fn()
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn: warnLog } } }))

let TranslateButton: typeof TranslateButtonType

interface Observed {
  callback: IntersectionObserverCallback
  targets: Set<Element>
}
const observers: Observed[] = []
class FakeObserver {
  observed: Observed
  constructor(callback: IntersectionObserverCallback) {
    this.observed = { callback, targets: new Set() }
    observers.push(this.observed)
  }
  observe(target: Element) {
    this.observed.targets.add(target)
  }
  unobserve(target: Element) {
    this.observed.targets.delete(target)
  }
  disconnect() {
    this.observed.targets.clear()
  }
}

const SPANISH: Record<string, string> = {
  '¿Dónde está la biblioteca? Mira': 'Where is the library? Look at',
  'este mapa': 'this map',
  'para llegar.': 'to get there.',
  'Una pregunta sobre libros': 'A question about books',
}

let detected = [{ detectedLanguage: 'es', confidence: 0.98 }]
let pairAvailability = 'available'
let detectorAvailability = 'available'
let translate = vi.fn(async (text: string) => SPANISH[text] ?? `[${text}]`)
let progress: ((event: Event & { loaded: number }) => void) | null = null
const create = vi.fn(async ({ monitor }: { monitor?: (m: EventTarget) => void }) => {
  const target = new EventTarget()
  monitor?.(target)
  progress = (event) => target.dispatchEvent(event)
  return { translate: (text: string) => translate(text) }
})

function stubApis() {
  vi.stubGlobal('LanguageDetector', {
    availability: async () => detectorAvailability,
    create: async () => ({ detect: async () => detected }),
  })
  vi.stubGlobal('Translator', {
    availability: async () => pairAvailability,
    create,
  })
}

beforeEach(async () => {
  vi.resetModules()
  ;({ TranslateButton } = await import('@/components/islands/translate-button'))
  observers.length = 0
  detected = [{ detectedLanguage: 'es', confidence: 0.98 }]
  pairAvailability = 'available'
  detectorAvailability = 'available'
  translate = vi.fn(async (text: string) => SPANISH[text] ?? `[${text}]`)
  progress = null
  create.mockClear()
  toast.mockClear()
  warnLog.mockClear()
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal('navigator', { ...navigator, language: 'en-US', languages: ['en-US'] })
  stubApis()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Comment({ id = 't1_es' }: { id?: string }) {
  return (
    <article>
      <h1 data-translate="">Una pregunta sobre libros</h1>
      <div data-translate="">
        <p>
          ¿Dónde está la biblioteca? Mira <a href="https://example.com/map">este mapa</a> para
          llegar.
        </p>
        <pre>
          <code>const libro = 1</code>
        </pre>
      </div>
      <footer>
        <TranslateButton fullname={id} />
      </footer>
      <article>
        <div data-translate="">
          <p>Una respuesta anidada que no se toca.</p>
        </div>
      </article>
    </article>
  )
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

const tap = (name: RegExp | string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })

describe('TranslateButton', () => {
  it('offers Translate for a Spanish comment and swaps the text, keeping links', async () => {
    const { container } = render(<Comment />)
    expect(screen.queryByRole('button')).toBeNull()

    await nearViewport()
    const button = screen.getByRole('button', { name: 'Translate' })
    expect(button.title).toBe('Translate from Spanish')

    await tap('Translate')
    const [paragraph] = container.querySelectorAll('p')
    expect(paragraph!.textContent).toBe('Where is the library? Look at this map to get there.')
    expect(container.querySelector('h1')!.textContent).toBe('A question about books')
    expect(container.querySelector('a')!.getAttribute('href')).toBe('https://example.com/map')
    expect(container.querySelector('a')!.textContent).toBe('this map')
    expect(container.querySelector('code')!.textContent).toBe('const libro = 1')
    expect(container.querySelectorAll('p')[1]!.textContent).toBe(
      'Una respuesta anidada que no se toca.',
    )
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ sourceLanguage: 'es', targetLanguage: 'en' }),
    )

    await tap('Show original')
    expect(paragraph!.textContent).toBe('¿Dónde está la biblioteca? Mira este mapa para llegar.')

    translate.mockClear()
    await tap('Show translation')
    expect(paragraph!.textContent).toBe('Where is the library? Look at this map to get there.')
    expect(translate).not.toHaveBeenCalled()
  })

  it('renders nothing on the server', () => {
    expect(renderToString(<TranslateButton fullname="t1_x" />)).not.toContain('<button')
  })

  it('renders nothing and observes nothing when the browser lacks the APIs', async () => {
    vi.stubGlobal('Translator', undefined)
    vi.stubGlobal('LanguageDetector', undefined)
    render(<Comment />)
    expect(observers).toHaveLength(0)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers nothing when the comment is already in the reader language', async () => {
    detected = [{ detectedLanguage: 'en', confidence: 0.99 }]
    vi.stubGlobal('navigator', { ...navigator, language: 'en-GB' })
    render(<Comment />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers nothing when the language pair is unavailable', async () => {
    pairAvailability = 'unavailable'
    render(<Comment />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers nothing when detection is unsure', async () => {
    detected = [{ detectedLanguage: 'es', confidence: 0.4 }]
    render(<Comment />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers nothing for an undetermined language', async () => {
    detected = [{ detectedLanguage: 'und', confidence: 0.99 }]
    render(<Comment />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('skips detection when its model would have to download without a tap', async () => {
    detectorAvailability = 'downloadable'
    render(<Comment />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offers nothing for text too short to detect', async () => {
    render(
      <article>
        <div data-translate="">ola</div>
        <TranslateButton fullname="t1_short" />
      </article>,
    )
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps the original text and shows a toast when translating fails', async () => {
    translate = vi.fn(async (text: string) => {
      if (text === 'este mapa') throw new Error('boom')
      return SPANISH[text] ?? text
    })
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    expect(container.querySelector('h1')!.textContent).toBe('Una pregunta sobre libros')
    expect(container.querySelector('a')!.textContent).toBe('este mapa')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: "Couldn't translate this." })
    expect(warnLog).toHaveBeenCalledWith('[translate:failed]', { name: 'Error', source: 'es' })
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  it('tries again after the translator fails to load', async () => {
    create.mockRejectedValueOnce(new DOMException('No activation', 'NotAllowedError'))
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    expect(toast).toHaveBeenCalledTimes(1)
    await tap('Translate')
    expect(container.querySelector('h1')!.textContent).toBe('A question about books')
  })

  it('creates the translator inside the tap, before anything else awaits', async () => {
    render(<Comment />)
    await nearViewport()
    fireEvent.click(screen.getByRole('button', { name: 'Translate' }))
    expect(create).toHaveBeenCalledTimes(1)
    await act(async () => {})
  })

  it('shows download progress while the model downloads', async () => {
    let finish: () => void = () => {}
    create.mockImplementationOnce(async ({ monitor }) => {
      const target = new EventTarget()
      monitor?.(target)
      progress = (event) => target.dispatchEvent(event)
      await new Promise<void>((resolve) => (finish = resolve))
      return { translate: (text: string) => translate(text) }
    })
    render(<Comment />)
    await nearViewport()
    await tap('Translate')
    await act(async () => {
      progress!(Object.assign(new Event('downloadprogress'), { loaded: 0.42 }))
    })
    expect(screen.getByRole('button').textContent).toContain('Downloading 42%')
    // Still pressable while busy, so a second press must do nothing.
    await act(async () => fireEvent.click(screen.getByRole('button')))
    expect(create).toHaveBeenCalledTimes(1)
    await act(async () => finish())
    expect(screen.getByRole('button', { name: 'Show original' }).title).toBe('Show original')
  })

  it('shows the word Translate with no icon as a design action', async () => {
    render(<Comment />)
    await nearViewport()
    const button = screen.getByRole('button', { name: 'Translate' })
    expect(button.textContent).toBe('Translate')
    expect(button.querySelector('svg')).toBeNull()
  })

  it('starts from the original everywhere when a live update replaced part of the text', async () => {
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    const heading = container.querySelector('h1')!
    expect(heading.textContent).toBe('A question about books')
    // LiveBody swaps the post body for new nodes; the title keeps its translated node.
    container
      .querySelector('p')!
      .replaceChildren(document.createTextNode('Una respuesta nueva con este mapa'))
    await tap('Show original')
    expect(heading.textContent).toBe('A question about books')
    expect(container.querySelector('p')!.textContent).toBe('[Una respuesta nueva con este mapa]')
    await tap('Show original')
    expect(heading.textContent).toBe('Una pregunta sobre libros')
  })

  it('puts the title back and offers Translate once an edit replaces only the body', async () => {
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    const heading = container.querySelector('h1')!
    await act(async () => {
      container.querySelector('p')!.replaceChildren('Una respuesta nueva')
    })
    expect(heading.textContent).toBe('Una pregunta sobre libros')
    await tap('Translate')
    expect(heading.textContent).toBe('A question about books')
    expect(container.querySelector('p')!.textContent).toBe('[Una respuesta nueva]')
  })

  /** A watched post with no text keeps an empty place for it. */
  async function translateTitleOnly() {
    const view = render(
      <article>
        <h1 data-translate="">Una pregunta sobre libros</h1>
        <div data-testid="body" />
        <TranslateButton fullname="t3_title" />
      </article>,
    )
    await nearViewport()
    return view
  }

  const bodyText = () => {
    const region = document.createElement('div')
    region.setAttribute('data-translate', '')
    region.textContent = 'Un texto nuevo'
    return region
  }

  it('offers Translate again when a post that had no text gains some', async () => {
    const { container } = await translateTitleOnly()
    await tap('Translate')
    await act(async () => {
      screen.getByTestId('body').append(bodyText())
    })
    const heading = container.querySelector('h1')!
    expect(heading.textContent).toBe('Una pregunta sobre libros')
    await tap('Translate')
    expect(heading.textContent).toBe('A question about books')
    expect(screen.getByTestId('body').textContent).toBe('[Un texto nuevo]')
  })

  it('translates text that arrived while translating, on the next press', async () => {
    let finish: () => void = () => {}
    translate = vi.fn(async (text: string) => {
      await new Promise<void>((resolve) => (finish = resolve))
      return SPANISH[text] ?? `[${text}]`
    })
    await translateTitleOnly()
    await tap('Translate')
    await act(async () => {
      screen.getByTestId('body').append(bodyText())
    })
    await act(async () => finish())
    const heading = screen.getByRole('heading')
    expect(heading.textContent).toBe('Una pregunta sobre libros')
    translate = vi.fn(async (text: string) => SPANISH[text] ?? `[${text}]`)
    await tap('Translate')
    expect(heading.textContent).toBe('A question about books')
    expect(screen.getByTestId('body').textContent).toBe('[Un texto nuevo]')
  })

  it('offers Translate when the body is replaced while translating', async () => {
    let finish: () => void = () => {}
    translate.mockImplementationOnce(async (text: string) => {
      await new Promise<void>((resolve) => (finish = resolve))
      return SPANISH[text]!
    })
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    const paragraph = container.querySelector('p')!
    await act(async () => {
      paragraph.replaceChildren('Una respuesta nueva')
    })
    await act(async () => finish())
    const heading = container.querySelector('h1')!
    expect(heading.textContent).toBe('Una pregunta sobre libros')
    expect(paragraph.textContent).toBe('Una respuesta nueva')
    await tap('Translate')
    expect(heading.textContent).toBe('A question about books')
    expect(paragraph.textContent).toBe('[Una respuesta nueva]')
  })

  it('stays translated when what is added has no text of its own to translate', async () => {
    translate = vi.fn(async (text: string) => (text === 'este mapa' ? '' : `[${text}]`))
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    await act(async () => {
      const reply = document.createElement('article')
      reply.append(bodyText())
      const code = document.createElement('code')
      code.textContent = 'x = 1'
      const region = container.querySelector('div[data-translate]')!
      region.append(' ', code)
      container.querySelector('article')!.append(reply, 'Editado hace un momento')
    })
    expect(screen.getByRole('button', { name: 'Show original' })).toBeTruthy()
    expect(container.querySelector('h1')!.textContent).toBe('[Una pregunta sobre libros]')
  })

  /** The thread page's post: the button moves in with the body once there is one. */
  function Post({ body, title = 'Una pregunta sobre libros' }: { body?: string; title?: string }) {
    return (
      <article>
        <h1 data-translate="">{title}</h1>
        {body ? (
          <div>
            <div data-translate="">{body}</div>
            <TranslateButton fullname="t3_post" />
          </div>
        ) : (
          <footer>
            <TranslateButton fullname="t3_post" />
          </footer>
        )}
      </article>
    )
  }

  const heading = () => screen.getByRole('heading')

  it('keeps the true original title when a refresh brings a body to a translated post', async () => {
    const view = render(<Post />)
    await nearViewport()
    await tap('Translate')
    view.rerender(<Post body="Un texto nuevo" />)
    await nearViewport()
    expect(heading().textContent).toBe('Una pregunta sobre libros')
    await tap('Translate')
    await tap('Show original')
    expect(heading().textContent).toBe('Una pregunta sobre libros')
  })

  const hide = (view: ReturnType<typeof render>) => act(async () => view.rerender(inPage('hidden')))
  const show = (view: ReturnType<typeof render>) =>
    act(async () => view.rerender(inPage('visible')))

  it('keeps a translation while its page is hidden and shown again', async () => {
    const view = render(inPage('visible'))
    await nearViewport()
    await tap('Translate')
    await hide(view)
    await show(view)
    expect(heading().textContent).toBe('A question about books')
    await tap('Show original')
    expect(heading().textContent).toBe('Una pregunta sobre libros')
  })

  it('writes nothing once it is gone while still translating', async () => {
    let finish: () => void = () => {}
    translate.mockImplementationOnce(async (text: string) => {
      await new Promise<void>((resolve) => (finish = resolve))
      return SPANISH[text]!
    })
    const page = (button: boolean) => (
      <article>
        <h1 data-translate="">Una pregunta sobre libros</h1>
        {button ? <TranslateButton fullname="t3_gone" /> : null}
      </article>
    )
    const view = render(page(true))
    await nearViewport()
    await tap('Translate')
    view.rerender(page(false))
    await act(async () => finish())
    expect(heading().textContent).toBe('Una pregunta sobre libros')
  })

  it('finishes a translation that was running when its page was hidden', async () => {
    let finish: () => void = () => {}
    translate.mockImplementationOnce(async (text: string) => {
      await new Promise<void>((resolve) => (finish = resolve))
      return SPANISH[text]!
    })
    const view = render(inPage('visible'))
    await nearViewport()
    await tap('Translate')
    await hide(view)
    await act(async () => finish())
    await show(view)
    expect(heading().textContent).toBe('A question about books')
    expect(screen.getByRole('button', { name: 'Show original' })).toBeTruthy()
  })

  it('looks again when a title read as the reader language gains a body', async () => {
    const detect = vi.fn(async (text: string) =>
      text.includes('biblioteca') ? detected : [{ detectedLanguage: 'en', confidence: 0.99 }],
    )
    vi.stubGlobal('LanguageDetector', {
      availability: async () => 'available',
      create: async () => ({ detect }),
    })
    const title = 'A long enough English title'
    const view = render(<Post title={title} />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
    view.rerender(<Post body="¿Dónde está la biblioteca? Mira" title={title} />)
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  it('looks again when a title too short to check gains a long body', async () => {
    const view = render(<Post title="Ayuda" />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
    view.rerender(<Post body="¿Dónde está la biblioteca? Mira" title="Ayuda" />)
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  const inPage = (mode: 'visible' | 'hidden') => (
    <Activity mode={mode}>
      <Post />
    </Activity>
  )

  /** A translation of one node that stays running until it is made to fail. */
  function holdTranslation(): () => void {
    let fail: () => void = () => {}
    translate.mockImplementationOnce(
      () => new Promise<string>((_, reject) => (fail = () => reject(new Error('late')))),
    )
    return () => fail()
  }

  /** A translator that stays loading until it is let through. */
  function holdTranslator(): () => void {
    let finish: () => void = () => {}
    create.mockImplementationOnce(async ({ monitor }) => {
      const target = new EventTarget()
      monitor?.(target)
      progress = (event) => target.dispatchEvent(event)
      await new Promise<void>((resolve) => (finish = resolve))
      return { translate: (text: string) => translate(text) }
    })
    return () => finish()
  }

  it('says nothing when a translation fails after the button is gone', async () => {
    const fail = holdTranslation()
    const view = render(<Post />)
    await nearViewport()
    await tap('Translate')
    view.unmount()
    await act(async () => fail())
    expect(toast).not.toHaveBeenCalled()
    expect(warnLog).not.toHaveBeenCalled()
  })

  it('says nothing when a translation fails after its hidden page is gone', async () => {
    const fail = holdTranslation()
    const view = render(inPage('visible'))
    await nearViewport()
    await tap('Translate')
    await hide(view)
    view.unmount()
    await act(async () => fail())
    expect(toast).not.toHaveBeenCalled()
    expect(warnLog).not.toHaveBeenCalled()
  })

  it('finishes a download that was running when its page was hidden', async () => {
    const finish = holdTranslator()
    const view = render(inPage('visible'))
    await nearViewport()
    await tap('Translate')
    await hide(view)
    await act(async () => {
      progress!(Object.assign(new Event('downloadprogress'), { loaded: 0.42 }))
    })
    await show(view)
    expect(screen.getByRole('button').textContent).toContain('Downloading 42%')
    await act(async () => finish())
    expect(heading().textContent).toBe('A question about books')
    expect(screen.getByRole('button', { name: 'Show original' })).toBeTruthy()
  })

  it('shows the percent on a press that joins a download already running', async () => {
    const finish = holdTranslator()
    render(
      <>
        <Comment id="t1_first" />
        <Comment id="t1_second" />
      </>,
    )
    await nearViewport()
    const [first, second] = screen.getAllByRole('button')
    await act(async () => fireEvent.click(first!))
    await act(async () => fireEvent.click(second!))
    await act(async () => {
      progress!(Object.assign(new Event('downloadprogress'), { loaded: 0.42 }))
    })
    expect(second!.textContent).toContain('Downloading 42%')
    expect(create).toHaveBeenCalledTimes(1)
    await act(async () => finish())
    expect(screen.getAllByRole('button', { name: 'Show original' })).toHaveLength(2)
  })

  it('starts nothing when the button goes away while the translator loads', async () => {
    const finish = holdTranslator()
    const view = render(<Post />)
    await nearViewport()
    await tap('Translate')
    view.unmount()
    await act(async () => finish())
    expect(translate).not.toHaveBeenCalled()
  })

  it('offers Translate again once an edit has replaced all the translated text', async () => {
    const { container } = render(<Comment />)
    await nearViewport()
    await tap('Translate')
    await act(async () => {
      for (const region of container.querySelectorAll('h1, p')) region.replaceChildren('Editado')
    })
    expect(screen.getByRole('button').textContent).toContain('Translate')
    await tap('Translate')
    expect(container.querySelector('p')!.textContent).toBe('[Editado]')
  })

  it('translates text with a very long run of spaces inside it without stalling', async () => {
    const { container } = render(<Comment />)
    await nearViewport()
    container.querySelector('h1')!.textContent = ` a${' '.repeat(60_000)}b `
    const started = performance.now()
    await tap('Translate')
    expect(performance.now() - started).toBeLessThan(1500)
    expect(container.querySelector('h1')!.textContent).toBe(` [a${' '.repeat(60_000)}b] `)
  })

  it('shares one observer between every button', async () => {
    render(
      <>
        <Comment id="t1_one" />
        <Comment id="t1_two" />
      </>,
    )
    expect(observers).toHaveLength(1)
    await nearViewport()
    expect(screen.getAllByRole('button', { name: 'Translate' })).toHaveLength(2)
  })

  it('offers nothing in a language the reader also lists', async () => {
    vi.stubGlobal('navigator', { ...navigator, language: 'en-US', languages: ['en-US', 'es-MX'] })
    render(<Comment />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('translates into Traditional Chinese for a reader in Taiwan, Simplified otherwise', async () => {
    vi.stubGlobal('navigator', { ...navigator, language: 'zh-TW', languages: [] })
    const first = render(<Comment id="t1_tw" />)
    await nearViewport()
    await tap('Translate')
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ sourceLanguage: 'es', targetLanguage: 'zh-Hant' }),
    )
    first.unmount()

    vi.stubGlobal('navigator', { ...navigator, language: 'zh-CN', languages: ['zh-CN'] })
    render(<Comment id="t1_cn" />)
    await nearViewport()
    await tap('Translate')
    expect(create).toHaveBeenLastCalledWith(
      expect.objectContaining({ sourceLanguage: 'es', targetLanguage: 'zh' }),
    )
  })

  it('tries detection again after the detector fails to load', async () => {
    const detectorCreate = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('No model', 'NotSupportedError'))
      .mockResolvedValue({ detect: async () => detected })
    vi.stubGlobal('LanguageDetector', {
      availability: async () => 'available',
      create: detectorCreate,
    })
    const first = render(<Comment id="t1_retry" />)
    await nearViewport()
    expect(screen.queryByRole('button')).toBeNull()
    first.unmount()

    render(<Comment id="t1_retry" />)
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
    expect(detectorCreate).toHaveBeenCalledTimes(2)
  })

  it('detects each item once, even after it remounts', async () => {
    const detect = vi.fn(async () => detected)
    vi.stubGlobal('LanguageDetector', {
      availability: async () => 'available',
      create: async () => ({ detect }),
    })
    const first = render(<Comment id="t1_same" />)
    await nearViewport()
    first.unmount()
    render(<Comment id="t1_same" />)
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
    expect(detect).toHaveBeenCalledTimes(1)
  })

  it('keeps Show original after going Back to a translated item', async () => {
    // The translation reads as the reader's language, as it would to the real detector.
    const detect = vi.fn(async (text: string) =>
      text.includes('biblioteca') ? detected : [{ detectedLanguage: 'en', confidence: 0.99 }],
    )
    vi.stubGlobal('LanguageDetector', {
      availability: async () => 'available',
      create: async () => ({ detect }),
    })
    const page = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <Comment />
      </Activity>
    )
    const view = render(page('visible'))
    await nearViewport()
    await tap('Translate')
    await act(async () => view.rerender(page('hidden')))
    await act(async () => view.rerender(page('visible')))
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Show original' })).toBeTruthy()
  })

  it('does not watch for added text when there is enough to check at the start', async () => {
    const watch = vi.spyOn(MutationObserver.prototype, 'observe')
    render(<Comment />)
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
    expect(watch).not.toHaveBeenCalled()
  })

  /** A post too short to check, with a place for a live update to add text. */
  const shortPost = (button = true) => (
    <article>
      <h1 data-translate="">Ayuda</h1>
      <div data-testid="body" />
      {button ? <TranslateButton fullname="t3_short_post" /> : null}
    </article>
  )

  const addText = (text: string) =>
    act(async () => {
      const region = document.createElement('div')
      region.setAttribute('data-translate', '')
      region.textContent = text
      screen.getByTestId('body').append(region)
    })

  function spyOnDetect() {
    const detect = vi.fn(async () => [{ detectedLanguage: 'en', confidence: 0.99 }])
    vi.stubGlobal('LanguageDetector', {
      availability: async () => 'available',
      create: async () => ({ detect }),
    })
    return detect
  }

  it('keeps watching a short post that is still short after a change', async () => {
    render(shortPost())
    await nearViewport()
    await addText('Hola')
    await addText('¿Dónde está la biblioteca? Mira')
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  it('stops watching once a short post is long enough to check', async () => {
    const detect = spyOnDetect()
    render(shortPost())
    await nearViewport()
    await addText('A long enough English body')
    await addText('and one more line of it')
    expect(detect).toHaveBeenCalledTimes(1)
  })

  it('stops watching a short post when the button goes away', async () => {
    const detect = spyOnDetect()
    const view = render(shortPost())
    await nearViewport()
    view.rerender(shortPost(false))
    await addText('A long enough English body')
    expect(detect).not.toHaveBeenCalled()
  })

  it('offers Translate when text is added straight under a short article', async () => {
    const { container } = render(shortPost())
    await nearViewport()
    await act(async () => {
      const region = document.createElement('div')
      region.setAttribute('data-translate', '')
      region.textContent = '¿Dónde está la biblioteca? Mira'
      container.querySelector('article')!.append(region)
    })
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  it('keeps the button on an item that comes back with too little text to check', async () => {
    const first = render(<Comment id="t1_shrunk" />)
    await nearViewport()
    first.unmount()
    render(
      <article>
        <div data-translate="">Hola</div>
        <TranslateButton fullname="t1_shrunk" />
      </article>,
    )
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' })).toBeTruthy()
  })

  it('falls back to the language code when the browser cannot name it', async () => {
    detected = [{ detectedLanguage: 'xx-invalid-tag-!!', confidence: 0.99 }]
    render(<Comment />)
    await nearViewport()
    expect(screen.getByRole('button', { name: 'Translate' }).title).toBe(
      'Translate from xx-invalid-tag-!!',
    )
  })
})
