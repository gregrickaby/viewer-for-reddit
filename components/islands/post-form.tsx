'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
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
 * The create-post form, wired to `createPost` and the upload route. Without script the form posts
 * text or a link by itself and comes back with the refusal. With it, a second press does nothing
 * while the first is out, a refusal moves to its field with everything still typed, and success
 * loads the new post, or says Reddit is still processing it.
 */
export function PostForm({ files, flair, ...props }: PostFormProps) {
  const [posted, formAction] = useActionState(createPost, null)
  const [sent, dispatch, isPending] = useActionState(send, null)
  const state = sent ?? posted
  const form = useRef<HTMLFormElement>(null)
  const busy = useRef(false)
  const [uploads] = useState(
    () => carriedUploads ?? createUploads({ prepare: () => prepareUpload() }),
  )
  const [unready, setUnready] = useState<{ message: string; field: PostField } | null>(null)
  const refused = state && !state.ok ? state : null
  const error =
    unready ?? (refused ? { message: refused.error.message, field: refused.field } : undefined)
  const processing = state?.ok && state.processing ? state.href : null

  useEffect(() => {
    carriedUploads = null
    for (const [name, value] of Object.entries(readCarried())) {
      const field = form.current?.elements.namedItem(name)
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        field.value ||= value
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }
  }, [])

  useEffect(() => {
    busy.current = false
    if (!state) return
    if (state.ok) {
      busy.current = true
      if (state.processing) uploads.clear()
      // A page load, so the post isn't drawn over this form, and Back doesn't return to it.
      else window.location.replace(state.href)
    } else if (state.field) {
      focusField(form.current, state.field)
    }
  }, [state, uploads])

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
    startTransition(() => dispatch(formData))
  }

  /** A click on another community's link, or on signing in again, keeps what was typed. */
  function carry(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return
    if (!event.target.closest('a[href$="/submit"], a[href^="/api/auth/login"]')) return
    const typed = Object.fromEntries(
      CARRIED_FIELDS.map((name) => {
        const field = form.current?.elements.namedItem(name)
        return [name, field && 'value' in field ? field.value : '']
      }),
    )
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
              defaultText={refused?.values.flairText}
              defaultValue={refused?.values.flairId}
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
        values={refused?.values}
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

/** What the last form carried over, read once. */
function readCarried(): Record<string, string> {
  try {
    const typed = sessionStorage.getItem(CARRIED)
    sessionStorage.removeItem(CARRIED)
    return typed ? (JSON.parse(typed) as Record<string, string>) : {}
  } catch {
    return {}
  }
}
