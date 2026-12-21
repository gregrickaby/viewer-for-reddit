'use client'

import { useEffect, useRef, useState } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

import { Action } from '@/components/design/action'
import { toast } from '@/lib/toasts'

import styles from './translate-button.module.css'

// Chrome's built-in AI APIs. Only the parts used here are declared.
type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available'

interface LanguagePair {
  sourceLanguage: string
  targetLanguage: string
}

interface Detection {
  detectedLanguage: string
  confidence: number
}

interface LanguageDetectorApi {
  availability(): Promise<Availability>
  create(): Promise<{ detect(text: string): Promise<Detection[]> }>
}

interface TranslatorInstance {
  translate(text: string): Promise<string>
}

interface TranslatorApi {
  availability(pair: LanguagePair): Promise<Availability>
  create(
    options: LanguagePair & { monitor?: (monitor: EventTarget) => void },
  ): Promise<TranslatorInstance>
}

interface Apis {
  detector: LanguageDetectorApi
  translator: TranslatorApi
}

type Phase = 'idle' | 'downloading' | 'translating' | 'translated' | 'original'

/** Below this, a detection is a guess. Short text often comes back unsure. */
const MIN_CONFIDENCE = 0.7
/** Shorter text ("lol", "ok") detects as almost anything. */
const MIN_CHARS = 20
const SAMPLE_CHARS = 1000
const NEAR_VIEWPORT = '400px 0px'
const FAILED = "Couldn't translate this."

let detector: ReturnType<LanguageDetectorApi['create']> | null = null
const detections = new Map<string, Promise<string | null>>()
const translators = new Map<string, Promise<TranslatorInstance>>()

/** One observer for every button: a long thread can hold hundreds. */
let observer: IntersectionObserver | null = null
const onNear = new Map<Element, () => void>()

function watchNear(article: Element, callback: () => void): () => void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        observer!.unobserve(entry.target)
        onNear.get(entry.target)?.()
        onNear.delete(entry.target)
      }
    },
    { rootMargin: NEAR_VIEWPORT },
  )
  onNear.set(article, callback)
  observer.observe(article)
  return () => {
    onNear.delete(article)
    observer?.unobserve(article)
  }
}

function getApis(): Apis | null {
  const scope = globalThis as { LanguageDetector?: LanguageDetectorApi; Translator?: TranslatorApi }
  return scope.LanguageDetector && scope.Translator
    ? { detector: scope.LanguageDetector, translator: scope.Translator }
    : null
}

function baseLanguage(tag: string): string {
  return tag.split('-')[0]!.toLowerCase()
}

/** Every language the reader lists, so a bilingual reader isn't offered their other language. */
function readsLanguage(tag: string): boolean {
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language]
  return languages.some((reader) => reader && baseLanguage(reader) === baseLanguage(tag))
}

/** The browser's language as a Translator target. Chinese keeps its script (`zh-Hant`). */
function getTargetLanguage(): string {
  const tag = navigator.language || 'en'
  const base = baseLanguage(tag)
  if (base !== 'zh') return base
  try {
    return new Intl.Locale(tag).maximize().script === 'Hant' ? 'zh-Hant' : 'zh'
  } catch {
    return 'zh'
  }
}

/** The item's own text regions, leaving out nested replies, which have their own button. */
function getRegions(article: Element): Element[] {
  return [...article.querySelectorAll('[data-translate]')].filter(
    (region) => region.closest('article') === article,
  )
}

function getTextNodes(regions: Element[]): Text[] {
  const nodes: Text[] = []
  for (const region of regions) {
    const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue?.trim() && !node.parentElement?.closest('code, pre')) {
        nodes.push(node as Text)
      }
    }
  }
  return nodes
}

function getLanguageName(tag: string): string {
  try {
    return new Intl.DisplayNames([navigator.language], { type: 'language' }).of(tag) ?? tag
  } catch {
    return tag
  }
}

async function detectSource(apis: Apis, text: string): Promise<string | null> {
  if (text.length < MIN_CHARS) return null
  // Detection starts on scroll, without a tap, so it can't start a model download.
  if ((await apis.detector.availability()) !== 'available') return null
  if (!detector) {
    detector = apis.detector.create()
    detector.catch(() => (detector = null))
  }
  const [top] = await (await detector).detect(text.slice(0, SAMPLE_CHARS))
  if (!top || top.confidence < MIN_CONFIDENCE || top.detectedLanguage === 'und') return null
  if (readsLanguage(top.detectedLanguage)) return null
  const pair = { sourceLanguage: top.detectedLanguage, targetLanguage: getTargetLanguage() }
  return (await apis.translator.availability(pair)) === 'unavailable' ? null : top.detectedLanguage
}

/** Detects once per item, so remounts (live polls, sort changes) reuse the answer. */
function getSource(apis: Apis, fullname: string, article: Element): Promise<string | null> {
  let source = detections.get(fullname)
  if (!source) {
    const text = getTextNodes(getRegions(article))
      .map((node) => node.nodeValue!.trim())
      .join(' ')
    // A failed detection isn't kept, so the item tries again when it next mounts.
    source = detectSource(apis, text).catch(() => {
      detections.delete(fullname)
      return null
    })
    detections.set(fullname, source)
  }
  return source
}

function getTranslator(
  apis: Apis,
  pair: LanguagePair,
  onProgress: (loaded: number) => void,
): Promise<TranslatorInstance> {
  const key = `${pair.sourceLanguage}>${pair.targetLanguage}`
  let translator = translators.get(key)
  if (!translator) {
    translator = apis.translator.create({
      ...pair,
      monitor: (monitor) =>
        monitor.addEventListener('downloadprogress', (event) =>
          onProgress((event as Event & { loaded: number }).loaded),
        ),
    })
    translators.set(key, translator)
    translator.catch(() => translators.delete(key))
  }
  return translator
}

async function translateNode(translator: TranslatorInstance, text: string): Promise<string> {
  const [, lead = '', core = '', trail = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? []
  return lead + (await translator.translate(core)) + trail
}

const LABELS: Record<Phase, string> = {
  idle: 'Translate',
  downloading: 'Downloading',
  translating: 'Translating…',
  translated: 'Show original',
  original: 'Show translation',
}

/**
 * Translates a post or comment on the reader's device, in browsers with Chrome's
 * Translator and LanguageDetector APIs. It swaps the text of the item's `data-translate`
 * regions node by node, so links and formatting stay. Elsewhere it renders nothing.
 */
export function TranslateButton({
  fullname,
  iconOnly = false,
  place,
}: {
  fullname: string
  iconOnly?: boolean
  /** Draws the button as the design's `Action` on a post or a comment. */
  place?: 'post' | 'comment'
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [source, setSource] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [percent, setPercent] = useState(0)
  const swap = useRef<{ originals: Map<Text, string>; translations: Map<Text, string> } | null>(
    null,
  )

  useEffect(() => {
    const apis = getApis()
    const article = ref.current?.closest('article')
    if (!apis || !article) return
    let active = true
    const unwatch = watchNear(article, () => {
      void getSource(apis, fullname, article).then((found) => {
        if (active) setSource(found)
      })
    })
    return () => {
      active = false
      unwatch()
    }
  }, [fullname])

  async function onClick() {
    const apis = getApis()
    const article = ref.current?.closest('article')
    if (!apis || !article || !source) return

    const done = swap.current
    if (done && [...done.originals.keys()].every((node) => node.isConnected)) {
      const showOriginal = phase === 'translated'
      for (const [node, text] of showOriginal ? done.originals : done.translations) {
        node.nodeValue = text
      }
      setPhase(showOriginal ? 'original' : 'translated')
      return
    }
    if (done) {
      // A live update replaced part of the text (the post body, say). Put the rest back
      // first, so the translation below starts from the original everywhere.
      for (const [node, text] of done.originals) if (node.isConnected) node.nodeValue = text
      swap.current = null
    }

    // Created first, inside the tap: a model download needs the tap's user activation.
    const pending = getTranslator(
      apis,
      { sourceLanguage: source, targetLanguage: getTargetLanguage() },
      (loaded) => {
        setPercent(Math.round(loaded * 100))
        setPhase(loaded < 1 ? 'downloading' : 'translating')
      },
    )
    setPhase('translating')
    try {
      const translator = await pending
      setPhase('translating')
      const nodes = getTextNodes(getRegions(article))
      const originals = new Map(nodes.map((node) => [node, node.nodeValue!]))
      const translations = new Map<Text, string>()
      // One at a time: the API queues translations anyway.
      for (const [node, text] of originals) {
        translations.set(node, await translateNode(translator, text))
      }
      for (const [node, text] of translations) node.nodeValue = text
      swap.current = { originals, translations }
      setPhase('translated')
    } catch (caught) {
      setPhase('idle')
      toast({ tone: 'error', message: FAILED })
      datadogLogs.logger.warn('[translate:failed]', {
        name: caught instanceof Error ? caught.name : 'unknown',
        source,
      })
    }
  }

  const busy = phase === 'downloading' || phase === 'translating'
  const label = phase === 'downloading' ? `${LABELS.downloading} ${percent}%` : LABELS[phase]

  return (
    <span className={styles.root} ref={ref}>
      {source && place ? (
        <Action
          aria-busy={busy || undefined}
          aria-label={label}
          disabled={busy}
          label={label}
          onClick={onClick}
          place={place}
          title={phase === 'idle' ? `Translate from ${getLanguageName(source)}` : label}
        />
      ) : source ? (
        <button
          aria-busy={busy || undefined}
          className={styles.button}
          disabled={busy}
          onClick={onClick}
          title={phase === 'idle' ? `Translate from ${getLanguageName(source)}` : label}
          type="button"
        >
          <svg aria-hidden="true" focusable="false" height="16" viewBox="0 0 20 20" width="16">
            <path d="M2.5 4.5h8M6.5 2.5v2M8.5 4.5c0 3.5-2.5 6.5-6 8M4.5 7.5c1 2 3 3.5 5 4" />
            <path d="M10.5 17.5l3-7.5 3 7.5M11.5 15h4" />
          </svg>
          <span className={iconOnly && !busy ? 'visually-hidden' : undefined}>{label}</span>
        </button>
      ) : null}
    </span>
  )
}
