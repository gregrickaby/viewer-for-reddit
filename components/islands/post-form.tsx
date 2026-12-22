'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type Dispatch,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'

import { createPost, prepareUpload } from '@/app/actions/submit'
import { FlairPicker, type FlairChoice } from '@/components/design/post/flair-picker'
import { MediaPicker } from '@/components/design/post/media-picker'
import { PostComposer } from '@/components/design/post/post-composer'
import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { unreachable } from '@/components/islands/hooks/use-enhanced-form'
import { createUploads, type Allowed, type Uploads } from '@/lib/browser/media-uploads'
import { IMAGE_TYPES, VIDEO_TYPES, type PostField, type PostFormState } from '@/lib/post-form'

/** What is typed, carried to another community's form. */
const CARRIED = 'post-draft'
const CARRIED_FIELDS = ['title', 'url', 'text']
/** The community whose form carried the draft. */
const CARRIED_FROM = 'from'
/** Whose draft it is, as a `readerTag`. */
const CARRIED_READER = 'reader'
/** The files, carried the same way. They only need to outlast a move within the app. */
let carriedUploads: Uploads | null = null

interface PostFormProps extends Omit<
  ComponentProps<typeof PostComposer>,
  | 'action'
  | 'error'
  | 'flair'
  | 'initialTab'
  | 'media'
  | 'onSubmit'
  | 'onTab'
  | 'pending'
  | 'ref'
  | 'values'
  | 'picker'
> {
  picker: ReactNode
  /** The reader's `readerTag`. A carried draft fills only their forms. */
  reader: string
  /** The files the community takes. Without it the form posts text and links only. */
  files?: Allowed
  flair?: {
    status: 'ready' | 'sign-in' | 'unavailable'
    required: boolean
    choices: FlairChoice[]
  } | null
}

async function send(state: PostFormState, formData: FormData): Promise<PostFormState> {
  try {
    return await createPost(state, formData)
  } catch (error) {
    const failed = unreachable(error)
    if (failed.ok) return state
    const text = (name: string) => String(formData.get(name) ?? '')
    return {
      ok: false,
      error: failed.error,
      field: null,
      values: {
        sr: text('sr'),
        title: text('title'),
        url: text('url'),
        text: text('text'),
        nsfw: formData.has('nsfw'),
        spoiler: formData.has('spoiler'),
      },
    }
  }
}

/** The media area, wired to the uploads, with what the form sends for them. */
function Files({
  allowed,
  error,
  uploads,
}: {
  allowed: Allowed
  error?: string
  uploads: Uploads
}) {
  const state = useSyncExternalStore(uploads.subscribe, uploads.get, uploads.get)
  const accept = [
    ...(allowed.images ? IMAGE_TYPES : []),
    ...(allowed.videos ? VIDEO_TYPES : []),
  ].join(',')
  return (
    <>
      <MediaPicker
        accept={accept}
        announcement={state.announcement}
        error={error}
        items={state.items}
        multiple={allowed.galleries}
        onAdd={(files) => uploads.add(files, allowed)}
        onCaption={uploads.caption}
        onMove={uploads.move}
        onPoster={uploads.setPoster}
        onRemove={uploads.remove}
        onRetry={uploads.retry}
        poster={state.poster}
        rejected={state.rejected}
      />
      {state.items.map((item) =>
        item.asset ? (
          <span hidden key={item.id}>
            <input name="asset" type="hidden" value={item.asset} />
            <input name="caption" type="hidden" value={item.caption} />
          </span>
        ) : null,
      )}
      {state.poster?.asset ? (
        <input name="poster" type="hidden" value={state.poster.asset} />
      ) : null}
    </>
  )
}

/** Why the form can't be sent yet, when the browser can tell. */
function notReady(
  formData: FormData,
  uploads: Uploads,
  flairRequired: boolean,
): { message: string; field: PostField } | null {
  if (flairRequired && !formData.get('flairId')) {
    return { message: 'This community requires post flair. Pick one.', field: 'flair' }
  }
  if (formData.get('kind') !== 'media') return null
  const { items, poster } = uploads.get()
  const no = (message: string) => ({ message, field: 'media' as const })
  if (!items.length) return no('Add an image or a video.')
  if (items.some((item) => item.status === 'error')) {
    return no("Remove the files that didn't upload, or try them again.")
  }
  if (items.some((item) => item.status === 'uploading')) return no('Wait for the upload to finish.')
  if (items.some((item) => item.kind === 'video') && !poster?.asset) {
    return no(
      poster?.status === 'making' || poster?.status === 'uploading'
        ? 'Wait for the poster to finish.'
        : 'Add a poster picture for the video.',
    )
  }
  return null
}

/**
 * The create-post form, wired to `createPost` and the upload route. Before the app's scripts load
 * the form posts text or a link by itself and comes back with the refusal. After, a second press
 * does nothing while the first is out, a refusal moves to its field with everything still typed, and success
 * loads the new post, or says Reddit is still processing it.
 */
export function PostForm(props: PostFormProps) {
  const [round, setRound] = useState(0)
  return <Draft key={round} {...props} restart={setRound} />
}

/** One post's form, from empty to sent. */
function Draft({
  files,
  flair,
  reader,
  restart,
  ...props
}: PostFormProps & { restart: Dispatch<SetStateAction<number>> }) {
  const [posted, formAction] = useActionState(createPost, null)
  const [sent, dispatch, isPending] = useActionState(send, null)
  const state = sent ?? posted
  const form = useRef<HTMLFormElement>(null)
  const busy = useRef(false)
  /** Whether this form has been on screen, and whether it has since given its draft away. */
  const shown = useRef(false)
  const gave = useRef(false)
  /** The post is with Reddit, so this form is done. */
  const finished = useRef(false)
  /** The files that went with the post, and the set they were in. */
  const posting = useRef<{ from: Uploads; ids: string[] } | null>(null)
  const [uploads, setUploads] = useState(
    () => carriedUploads ?? createUploads({ prepare: () => prepareUpload() }),
  )
  const [unready, setUnready] = useState<{ message: string; field: PostField } | null>(null)
  const refused = state && !state.ok ? state : null
  // Only a post made before the scripts loaded comes back to empty fields. After that the fields
  // still hold what was typed, and giving it to them as their default would hide that it is unsent.
  const returned = posted && !posted.ok ? posted.values : undefined
  const error =
    unready ?? (refused ? { message: refused.error.message, field: refused.field } : undefined)
  const processing = state?.ok && state.processing ? state.href : null

  /** Adds the carried files to this form's own, or takes their set when it has had them all. */
  const takeFiles = useEffectEvent((carried: Uploads, given: boolean) => {
    if (carried === uploads || !(given || carried.get().items.length)) return
    if (carried.has(uploads)) setUploads(carried)
    // Only a form that takes files has any of its own.
    else uploads.merge(carried, files!)
  })
  const isSent = useEffectEvent(() => state?.ok)

  // A page left is kept, hidden, and this runs again when it comes back.
  useEffect(() => {
    // This form's post went through while it was away: what was carried is for the next one.
    if (isSent()) return
    const carried = carriedUploads
    carriedUploads = null
    const again = shown.current
    const given = gave.current
    shown.current = true
    gave.current = false
    const { [CARRIED_FROM]: from, ...typed } = readCarried(reader)
    // A press that went nowhere leaves this form's own words behind, older than what it has now.
    if (again && from === props.sr) return
    if (carried) takeFiles(carried, given)
    for (const [name, value] of Object.entries(typed)) {
      const field = form.current?.elements.namedItem(name)
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        // A kept form takes the newer words, and nothing empty unless its own had moved on.
        if (again ? value || given : !field.value) field.value = value
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }
  }, [props.sr, reader])

  // A form whose post is processing starts over once it is out of sight.
  useLayoutEffect(
    () => () => {
      if (!finished.current) return
      finished.current = false
      restart((round) => round + 1)
    },
    [restart],
  )

  useEffect(() => {
    busy.current = false
    if (!state) return
    if (state.ok) {
      busy.current = true
      if (state.processing) {
        finished.current = true
        posting.current?.from.clear(posting.current.ids)
      }
      // A page load, so the post isn't drawn over this form, and Back doesn't return to it.
      else window.location.replace(state.href)
    } else if (state.field) {
      focusField(form.current, state.field)
    }
  }, [state])

  useEffect(() => {
    if (unready) focusField(form.current, unready.field)
  }, [unready])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const formData = new FormData(event.currentTarget)
    const missing = notReady(formData, uploads, flair?.required ?? false)
    setUnready(missing)
    if (missing) return
    busy.current = true
    posting.current = { from: uploads, ids: uploads.get().items.map((item) => item.id) }
    startTransition(() => dispatch(formData))
  }

  /** A click on another community's link, or on signing in again, keeps what was typed. */
  function carry(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return
    const link = event.target.closest('a[href$="/submit"], a[href^="/api/auth/login"]')
    // A press that opens elsewhere, or stays here, leaves this form as it is.
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (link.getAttribute('href')!.toLowerCase() === `/r/${props.sr}/submit`.toLowerCase()) return
    const typed = Object.fromEntries([
      [CARRIED_FROM, props.sr],
      [CARRIED_READER, reader],
      ...CARRIED_FIELDS.flatMap((name) => {
        const field = form.current?.elements.namedItem(name)
        return field && 'value' in field ? [[name, field.value]] : []
      }),
    ])
    gave.current = true
    carriedUploads = uploads
    try {
      sessionStorage.setItem(CARRIED, JSON.stringify(typed))
    } catch {
      // Storage can be blocked. The next form then starts empty.
    }
  }

  if (processing) {
    return (
      <EmptyState
        action={<ButtonLink href={processing}>See your posts</ButtonLink>}
        headingLevel={2}
        title="Your post is being processed"
      >
        Reddit is still working on the file. The post appears on your profile when it&apos;s done.
      </EmptyState>
    )
  }

  return (
    <div onClickCapture={carry}>
      <PostComposer
        {...props}
        action={formAction}
        error={error}
        flair={
          flair ? (
            <FlairPicker
              choices={flair.choices}
              defaultText={returned?.flairText}
              defaultValue={returned?.flairId}
              error={error?.field === 'flair' ? error.message : undefined}
              id="post-flair"
              required={flair.required}
              signInHref={`/api/auth/login?next=${encodeURIComponent(`/r/${props.sr}/submit`)}`}
              status={flair.status}
            />
          ) : undefined
        }
        initialTab={uploads.tab()}
        media={
          files && (files.images || files.videos) ? (
            <Files
              allowed={files}
              error={error?.field === 'media' ? error.message : undefined}
              uploads={uploads}
            />
          ) : undefined
        }
        onSubmit={onSubmit}
        onTab={(tab) => {
          uploads.setTab(tab)
          setUnready(null)
        }}
        pending={isPending || state?.ok}
        ref={form}
        values={returned}
      />
    </div>
  )
}

/** Puts the reader at the field a refusal is about. */
function focusField(form: HTMLFormElement | null, name: PostField) {
  const field = form?.elements.namedItem(name)
  if (field instanceof HTMLElement) field.focus()
  else form?.querySelector<HTMLElement>(`[data-field="${name}"] button`)?.focus()
}

/** What this reader's last form carried over, read once. Anyone else's is thrown away. */
function readCarried(reader: string): Record<string, string> {
  try {
    const stored = sessionStorage.getItem(CARRIED)
    sessionStorage.removeItem(CARRIED)
    if (!stored) return {}
    const { [CARRIED_READER]: owner, ...typed } = JSON.parse(stored) as Record<string, string>
    return owner === reader ? typed : {}
  } catch {
    return {}
  }
}
