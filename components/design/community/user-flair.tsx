'use client'

import { useState, type FormEvent, type ReactNode } from 'react'

import { Flair, type FlairProps } from '@/components/design/people/author-marks'
import { Avatar } from '@/components/design/people/avatar'
import { FlairName, type FlairChoice } from '@/components/design/post/flair-picker'
import { Button, ButtonLink } from '@/components/design/ui/button'
import { Choice } from '@/components/design/ui/choice'
import { Icon } from '@/components/design/ui/icon'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/ui/menu-panel'
import { TextField } from '@/components/design/ui/text-field'
import { FLAIR_TEXT_MAX } from '@/lib/post-form'

import styles from './user-flair.module.css'

/**
 * The reader's own name and flair in a community, with the pencil that opens the panel of its
 * flairs. The panel opens before the app's scripts load; with scripting off the pencil is hidden,
 * since the flairs are read only when it is pressed.
 *
 * @summary the reader's flair in a community and the button that changes it
 */
export function UserFlair({
  avatar,
  children,
  editable,
  flair,
  onEdit,
  panelId,
  username,
}: {
  /** The reader's picture. */
  avatar: string | null
  /** What the panel holds, such as `UserFlairForm`. */
  children: ReactNode
  /** The community lets the reader pick their own flair. Without it there is no pencil. */
  editable: boolean
  /** The reader's flair here, or null when they have none. */
  flair: FlairProps | null
  /** Runs when the pencil is pressed, to read the flairs. */
  onEdit?: () => void
  /** The panel's id, unique on the page. */
  panelId: string
  /** The reader's name, without `u/`. */
  username: string
}) {
  return (
    <div className={styles.root}>
      <Avatar size={32} src={avatar} />
      <div className={styles.who}>
        <span className={styles.name}>u/{username}</span>
        {flair ? <Flair flair={flair} /> : null}
      </div>
      {editable ? (
        <>
          <button
            aria-label="Edit user flair"
            className={styles.edit}
            onClick={onEdit}
            popoverTarget={panelId}
            type="button"
          >
            <Icon name="edit" size={16} />
          </button>
          <MenuPanel id={panelId} placement="centered" title="User flair">
            {children}
          </MenuPanel>
        </>
      ) : null}
    </div>
  )
}

interface UserFlairFormProps {
  /**
   * `loading` while the flairs are read; `sign-in` is a sign-in without the flair permission;
   * `signed-out` is a sign-in that has ended.
   */
  status: 'loading' | 'ready' | 'sign-in' | 'signed-out' | 'unavailable'
  /** The community's flairs the reader can pick. */
  choices?: FlairChoice[]
  /** The reader's flair now: its template and words. */
  current?: { id: string | null; text: string }
  /** Why the last change failed. */
  error?: string
  /** A change is being saved. */
  pending?: boolean
  /** The sign-in address, for `sign-in` and `signed-out`. */
  signInHref?: string
  /** Gets `flairId`, and `flairText` when the picked flair takes the reader's words. */
  onApply: (formData: FormData) => void
  /** Removes the reader's flair. */
  onClear: () => void
}

/**
 * The inside of the user flair panel: the community's flairs as radios, a field for the words of
 * one that allows it, then Clear Flair and Apply.
 *
 * @summary the flairs a reader can give themselves, with Clear Flair and Apply
 */
export function UserFlairForm({
  choices = [],
  current,
  error,
  onApply,
  onClear,
  pending = false,
  signInHref,
  status,
}: UserFlairFormProps) {
  const [picked, setPicked] = useState<string>()
  const value = picked ?? current?.id ?? ''
  const chosen = choices.find((choice) => choice.id === value)

  if (status === 'loading') {
    return <MenuPanelText role="status">Loading flair…</MenuPanelText>
  }
  if (status === 'sign-in' || status === 'signed-out') {
    return (
      <>
        <MenuPanelText>
          {status === 'sign-in'
            ? "To change your flair, sign in again. Reddit asks for new permissions, and your current sign-in doesn't include them."
            : 'Your sign-in has ended. Sign in again to change your flair.'}
        </MenuPanelText>
        <MenuPanelFooter>
          <ButtonLink href={signInHref ?? '/api/auth/login'}>Sign in again</ButtonLink>
        </MenuPanelFooter>
      </>
    )
  }
  if (status === 'unavailable') {
    return (
      <MenuPanelText role="alert">
        Couldn&apos;t load this community&apos;s flair. Close this and try again.
      </MenuPanelText>
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onApply(new FormData(event.currentTarget))
  }

  return (
    <form aria-busy={pending || undefined} className={styles.form} onSubmit={submit}>
      <div className={styles.scroll}>
        {choices.length === 0 ? (
          <p className={styles.none}>This community has no flair you can pick.</p>
        ) : (
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>Select your community flair</legend>
            {choices.map((choice) => (
              <Choice
                checked={value === choice.id}
                key={choice.id}
                label={<FlairName choice={choice} />}
                name="flairId"
                onChange={() => setPicked(choice.id)}
                required
                value={choice.id}
              />
            ))}
          </fieldset>
        )}
      </div>
      {chosen?.editable ? (
        <div className={styles.words}>
          <TextField
            defaultValue={chosen.id === current?.id ? current.text : chosen.text}
            key={chosen.id}
            label="Flair text"
            maxLength={FLAIR_TEXT_MAX}
            name="flairText"
          />
        </div>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <MenuPanelFooter>
        <span className={styles.actions}>
          <Button disabled={pending} onClick={onClear} size="sm" variant="secondary">
            Clear Flair
          </Button>
          <Button disabled={pending || !chosen} size="sm" type="submit">
            Apply
          </Button>
        </span>
      </MenuPanelFooter>
    </form>
  )
}
