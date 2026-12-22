'use client'

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type ComponentProps,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'

import { createPost } from '@/app/actions/submit'
import { PostComposer } from '@/components/design/post/post-composer'
import { unreachable } from '@/components/islands/hooks/use-enhanced-form'
import type { PostFormState } from '@/lib/post-form'

/** What is typed, carried to another community's form. */
const CARRIED = 'post-draft'
const CARRIED_FIELDS = ['title', 'url', 'text']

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

/**
 * The create-post form, wired to `createPost`. Without script the form posts by itself and comes
 * back with the refusal. With it, a second press does nothing while the first is out, a refusal
 * moves to its field with everything still typed, and success loads the new post.
 */
export function PostForm(
  props: Omit<
    ComponentProps<typeof PostComposer>,
    'action' | 'error' | 'onSubmit' | 'pending' | 'ref' | 'values' | 'picker'
  > & { picker: ReactNode },
) {
  const [posted, formAction] = useActionState(createPost, null)
  const [sent, dispatch, isPending] = useActionState(send, null)
  const state = sent ?? posted
  const form = useRef<HTMLFormElement>(null)
  const busy = useRef(false)

  useEffect(() => {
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
      // A page load, so the post isn't drawn over this form, and Back doesn't return to it.
      window.location.replace(state.href)
    } else if (state.field) {
      const field = form.current?.elements.namedItem(state.field)
      if (field instanceof HTMLElement) field.focus()
    }
  }, [state])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    busy.current = true
    const formData = new FormData(event.currentTarget)
    startTransition(() => dispatch(formData))
  }

  /** A click on another community's link keeps what was typed for its form. */
  function carry(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || !event.target.closest('a[href$="/submit"]')) return
    const typed = Object.fromEntries(
      CARRIED_FIELDS.map((name) => {
        const field = form.current?.elements.namedItem(name)
        return [name, field && 'value' in field ? field.value : '']
      }),
    )
    try {
      sessionStorage.setItem(CARRIED, JSON.stringify(typed))
    } catch {
      // Storage can be blocked. The next form then starts empty.
    }
  }

  return (
    <div onClickCapture={carry}>
      <PostComposer
        {...props}
        action={formAction}
        error={
          state && !state.ok ? { message: state.error.message, field: state.field } : undefined
        }
        onSubmit={onSubmit}
        pending={isPending || state?.ok}
        ref={form}
        values={state && !state.ok ? state.values : undefined}
      />
    </div>
  )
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
