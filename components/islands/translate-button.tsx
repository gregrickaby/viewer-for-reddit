'use client'

import { useEffect, useRef, useState } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

import { Action } from '@/components/design/ui/action'
import { toast } from '@/lib/browser/toasts'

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
const detections = new Map<
  string,
  { source: Promise<string | null>; length: number; found: boolean }
>()
interface SharedTranslator {
  ready: Promise<TranslatorInstance>
  /** Who hears of the download, or null once it is over. */
  listeners: Set<(loaded: number) => void> | null
}
const translators = new Map<string, SharedTranslator>()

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

/** Whether the item's text is still the text that was translated, with none added or gone. */
function isSameText(originals: Map<Text, string>, article: Element): boolean {
  return (
    [...originals.keys()].every((node) => node.isConnected) &&
    getTextNodes(getRegions(article)).every((node) => originals.has(node))
  )
}

/** Writes each text into its node, if the node is still on the page. */
function writeText(texts: Map<Text, string>): void {
  for (const [node, text] of texts) if (node.isConnected) node.nodeValue = text
}

/** The text a detection reads. */
function readText(article: Element): string {
  return getTextNodes(getRegions(article))
    .map((node) => node.nodeValue!.trim())
    .join(' ')
}

function getLanguageName(tag: string): string {
  try {
    return new Intl.DisplayNames([navigator.language], { type: 'language' }).of(tag) ?? tag
  } catch {
    return tag
  }
}

async function detectSource(apis: Apis, text: string): Promise<string | null> {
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

/**
 * Detects once per item, so remounts (live polls, sort changes) reuse the answer. A found
 * language holds whatever the text now reads, which may be a translation. "None" holds only
 * for text of the length it was read from.
 */
function getSource(apis: Apis, fullname: string, article: Element): Promise<string | null> {
  const saved = detections.get(fullname)
  if (saved?.found) return saved.source
  const text = readText(article)
  if (saved?.length === text.length) return saved.source
  // Not kept: a refresh can bring the item enough text to check.
  if (text.length < MIN_CHARS) return Promise.resolve(null)
  // A failed detection isn't kept, so the item tries again when it next mounts.
  const source = detectSource(apis, text).catch(() => {
    detections.delete(fullname)
    return null
  })
  const detection = { source, length: text.length, found: false }
  detections.set(fullname, detection)
  void source.then((language) => (detection.found = language !== null))
  return source
}

function getTranslator(
  apis: Apis,
  pair: LanguagePair,
  onProgress: (loaded: number) => void,
): Promise<TranslatorInstance> {
  const key = `${pair.sourceLanguage}>${pair.targetLanguage}`
  let shared = translators.get(key)
  if (!shared) {
    const listeners = new Set<(loaded: number) => void>()
    const ready = apis.translator.create({
      ...pair,
      monitor: (monitor) =>
        monitor.addEventListener('downloadprogress', (event) => {
          const { loaded } = event as Event & { loaded: number }
          for (const listener of listeners) listener(loaded)
        }),
    })
    const created: SharedTranslator = { ready, listeners }
    translators.set(key, created)
    const release = () => {
      listeners.clear()
      created.listeners = null
    }
    ready.then(release, () => {
      release()
      translators.delete(key)
    })
    shared = created
  }
  shared.listeners?.add(onProgress)
  return shared.ready
}

async function translateNode(translator: TranslatorInstance, text: string): Promise<string> {
  // No pattern: one that keeps the outer spaces backtracks badly on a long inner run.
  const core = text.trim()
  const start = text.indexOf(core)
  return text.slice(0, start) + (await translator.translate(core)) + text.slice(start + core.length)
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
export function TranslateButton({ fullname }: { fullname: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [source, setSource] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [percent, setPercent] = useState(0)
  const swap = useRef<{ originals: Map<Text, string>; translations: Map<Text, string> } | null>(
    null,
  )
  // A removed or moved button puts the text back. React also cleans up when it hides a kept
  // page, where the button stays in the document and the translation stays with it.
  useEffect(() => {
    const place = ref.current
    return () => {
      if (place?.isConnected) return
      if (swap.current) writeText(swap.current.originals)
      swap.current = null
    }
  }, [])

  useEffect(() => {
    const apis = getApis()
    const article = ref.current?.closest('article')
    if (!apis || !article) return
    let active = true
    // Only for an item with too little text to check, until it gains enough.
    let growth: MutationObserver | null = null
    const check = (changes?: MutationRecord[]) => {
      // Changes inside nested replies leave this item's own text as it was.
      if (changes?.every(({ target }) => (target as Element).closest('article') !== article)) return
      if (!detections.get(fullname)?.found && readText(article).length < MIN_CHARS) {
        if (!growth) {
          growth = new MutationObserver(check)
          // Added nodes only, so a translation, which rewrites text in place, doesn't count.
          growth.observe(article, { childList: true, subtree: true })
        }
        return
      }
      growth?.disconnect()
      void getSource(apis, fullname, article).then((found) => {
        if (active) setSource(found)
      })
    }
    const unwatch = watchNear(article, check)
    return () => {
      active = false
      unwatch()
      growth?.disconnect()
    }
  }, [fullname])

  async function onClick() {
    const apis = getApis()
    // Kept here: React lets go of the ref while the page is hidden.
    const place = ref.current
    const article = place?.closest('article')
    // Marked busy, not disabled, so it can still be pressed.
    if (!apis || !place || !article || !source || busy) return

    const done = swap.current
    if (done && isSameText(done.originals, article)) {
      const showOriginal = phase === 'translated'
      writeText(showOriginal ? done.originals : done.translations)
      setPhase(showOriginal ? 'original' : 'translated')
      return
    }
    if (done) {
      // A live update changed the text (a new post body, say). Put the rest back first, so
      // the translation below starts from the original everywhere.
      writeText(done.originals)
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
      if (!place.isConnected) return
      setPhase('translating')
      const nodes = getTextNodes(getRegions(article))
      const originals = new Map(nodes.map((node) => [node, node.nodeValue!]))
      const translations = new Map<Text, string>()
      // One at a time: the API queues translations anyway.
      for (const [node, text] of originals) {
        translations.set(node, await translateNode(translator, text))
      }
      if (!place.isConnected) return
      // Nothing watches the text while it translates. Nothing is written yet, so if it changed,
      // the originals are still in place.
      if (!isSameText(originals, article)) {
        setPhase('idle')
        return
      }
      writeText(translations)
      swap.current = { originals, translations }
      setPhase('translated')
    } catch (caught) {
      // The button is gone, and the reader may be somewhere else.
      if (!place.isConnected) return
      setPhase('idle')
      toast({ tone: 'error', message: FAILED })
      datadogLogs.logger.warn('[translate:failed]', {
        name: caught instanceof Error ? caught.name : 'unknown',
        source,
      })
    }
  }

  // An edit or a live update can change the text under the button.
  const swapped = phase === 'translated' || phase === 'original'
  useEffect(() => {
    const article = ref.current?.closest('article')
    if (!swapped || !article) return
    const check = () => {
      const done = swap.current
      if (!done || isSameText(done.originals, article)) return
      // The new text isn't translated, so the rest goes back to the original to match it.
      writeText(done.originals)
      swap.current = null
      setPhase('idle')
    }
    // The text can have changed while the page was hidden, with nothing watching.
    check()
    const observer = new MutationObserver(check)
    observer.observe(article, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [swapped])

  const busy = phase === 'downloading' || phase === 'translating'
  const label = phase === 'downloading' ? `${LABELS.downloading} ${percent}%` : LABELS[phase]

  // `display: contents`: an item without a button keeps its spacing.
  return (
    <span ref={ref} style={{ display: 'contents' }}>
      {source ? (
        <Action
          aria-busy={busy || undefined}
          aria-disabled={busy || undefined}
          aria-label={label}
          label={label}
          onClick={onClick}
          place="comment"
          title={phase === 'idle' ? `Translate from ${getLanguageName(source)}` : label}
        />
      ) : null}
    </span>
  )
}
