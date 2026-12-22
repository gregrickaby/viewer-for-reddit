'use client'

import { unstable_rethrow } from 'next/navigation'
import { useId, useState, useTransition, type ComponentProps } from 'react'

import { loadUserFlair, saveUserFlair } from '@/app/actions/user-flair'
import { UserFlair, UserFlairForm } from '@/components/design/community/user-flair'
import { toast } from '@/lib/browser/toasts'

import { trackWrite } from './writes-in-flight'

interface UserFlairControlProps {
  /** The community's name. */
  name: string
  username: string
  avatar: string | null
  editable: boolean
  flair: ComponentProps<typeof UserFlair>['flair']
  templateId: string | null
  /** The flair's words. */
  text?: string
}

type Choices = Pick<ComponentProps<typeof UserFlairForm>, 'status' | 'choices'>

/**
 * The sidebar's user flair block. The community's flairs are read the first time the panel opens,
 * and Apply or Clear Flair saves through a Server Action, which draws the page again.
 */
export function UserFlairControl({
  avatar,
  editable,
  flair,
  name,
  templateId,
  text = '',
  username,
}: UserFlairControlProps) {
  const panelId = useId()
  const [{ choices, status }, setChoices] = useState<Choices>({ status: 'loading' })
  const [asked, setAsked] = useState(false)
  const [error, setError] = useState<string>()
  const [pending, startTransition] = useTransition()
  const signInHref = `/api/auth/login?next=${encodeURIComponent(`/r/${name}`)}`

  async function load() {
    setError(undefined)
    if (asked) return
    setAsked(true)
    setChoices({ status: 'loading' })
    let next: Choices = { status: 'unavailable' }
    try {
      const result = await loadUserFlair(name)
      if (result.ok) next = result.data
      else if (result.error.code === 'SCOPE') next = { status: 'sign-in' }
      else if (result.error.code === 'SIGNED_OUT') next = { status: 'signed-out' }
    } catch {
      // A dropped connection reads as a failed load.
    }
    setChoices(next)
    // A failed read is tried again the next time the panel opens.
    if (next.status === 'unavailable' || next.status === 'signed-out') setAsked(false)
  }

  /** Shown in the panel, and as a toast too when the panel was closed before the answer came. */
  function failed(message: string) {
    setError(message)
    if (document.getElementById(panelId)?.matches(':popover-open') === false) {
      toast({ tone: 'error', message })
    }
  }

  function save(formData: FormData) {
    formData.set('name', name)
    setError(undefined)
    startTransition(async () => {
      try {
        const result = await trackWrite(saveUserFlair(formData))
        if (result.ok) document.getElementById(panelId)?.hidePopover?.()
        else failed(result.error.message)
      } catch (error) {
        // An ended session's redirect goes through; only a dropped request is a failed save.
        unstable_rethrow(error)
        failed("Couldn't save your flair. Try again.")
      }
    })
  }

  function clear() {
    const formData = new FormData()
    formData.set('flairId', '')
    save(formData)
  }

  return (
    <UserFlair
      avatar={avatar}
      editable={editable}
      flair={flair}
      onEdit={load}
      panelId={panelId}
      username={username}
    >
      <UserFlairForm
        choices={choices}
        current={{ id: templateId, text }}
        error={error}
        // A saved change starts the radios over from what the reader now has.
        key={`${templateId}:${text}`}
        onApply={save}
        onClear={clear}
        pending={pending}
        signInHref={signInHref}
        status={status}
      />
    </UserFlair>
  )
}
