'use client'

import Image from 'next/image'
import { useState, type KeyboardEvent } from 'react'

import type { FlairProps } from '@/components/design/people/author-marks'
import { Button, ButtonLink } from '@/components/design/ui/button'
import { Choice } from '@/components/design/ui/choice'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/ui/menu-panel'
import { TextField } from '@/components/design/ui/text-field'
import { FLAIR_TEXT_MAX } from '@/lib/post-form'

import styles from './flair-picker.module.css'

/** One flair the community offers for a new post. */
export interface FlairChoice {
  id: string
  /** Reddit's own words, emoji codes included: what the flair text field starts with. */
  text: string
  /** The flair as it shows, with emoji as pictures. Without them `text` shows. */
  parts?: FlairProps['parts']
  /** The reader may write their own words on it. */
  editable: boolean
}

interface FlairPickerProps {
  /** The panel's id, unique on the page. */
  id: string
  /** The community's flairs, in the order listed. */
  choices: FlairChoice[]
  /** The community takes no post without flair. */
  required?: boolean
  /**
   * `sign-in` is a sign-in from before the flair permission. `unavailable` is flair that couldn't
   * be read.
   */
  status?: 'ready' | 'sign-in' | 'unavailable'
  /** The sign-in address, for `sign-in`. */
  signInHref?: string
  /** The flair picked before a refusal. */
  defaultValue?: string
  /** The text typed for the flair in `defaultValue`. */
  defaultText?: string
  /** A refusal about flair. */
  error?: string
}

/** A flair's words and emoji. An emoji is named only when there are no words to name the flair. */
export function FlairName({ choice: { parts, text } }: { choice: FlairChoice }) {
  if (!parts) return text
  const worded = parts.some((part) => part.kind === 'text' && part.text.trim())
  return parts.map((part, index) =>
    part.kind === 'emoji' ? (
      <Image
        alt={worded ? '' : part.name}
        className={styles.emoji}
        height={16}
        key={index}
        src={part.src}
        unoptimized
        width={16}
      />
    ) : (
      part.text
    ),
  )
}

/** Enter on a flair field is done with the panel, not with the post. */
function closeOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
  event.preventDefault()
  event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
}

/**
 * The flair button of the create-post form and its panel of radios. The radios are in the form's
 * page, so they are sent with it, and the panel opens before the app's scripts load. A flair that allows it gets
 * a field for its words.
 *
 * @summary the button and panel that pick a post's flair
 */
export function FlairPicker({
  choices,
  defaultText,
  defaultValue = '',
  error,
  id,
  required = false,
  signInHref,
  status = 'ready',
}: FlairPickerProps) {
  const [picked, setPicked] = useState(defaultValue)
  const chosen = choices.find((choice) => choice.id === picked)
  const label = chosen ? (
    <span>
      <FlairName choice={chosen} />
    </span>
  ) : required ? (
    'Add flair (required)'
  ) : (
    'Add flair'
  )
  return (
    <div className={styles.flair} data-field="flair">
      <button className={styles.trigger} popoverTarget={id} type="button">
        {label}
      </button>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <MenuPanel id={id} placement="centered" title="Post flair">
        {status === 'sign-in' ? (
          <>
            <MenuPanelText>
              To add flair, sign in again. Reddit asks for new permissions, and your current sign-in
              doesn&apos;t include them.
            </MenuPanelText>
            <MenuPanelFooter>
              <ButtonLink href={signInHref ?? '/api/auth/login'}>Sign in again</ButtonLink>
            </MenuPanelFooter>
          </>
        ) : status === 'unavailable' ? (
          <MenuPanelText>
            Couldn&apos;t load this community&apos;s flair. Reload to try again.
          </MenuPanelText>
        ) : (
          <>
            <div className={styles.scroll}>
              <fieldset className={styles.choices}>
                <legend className="visually-hidden">Flair</legend>
                {required ? null : (
                  <Choice
                    checked={picked === ''}
                    label="No flair"
                    name="flairId"
                    onChange={() => setPicked('')}
                    onKeyDown={closeOnEnter}
                    value=""
                  />
                )}
                {choices.map((choice) => (
                  <Choice
                    checked={picked === choice.id}
                    key={choice.id}
                    label={<FlairName choice={choice} />}
                    name="flairId"
                    onChange={() => setPicked(choice.id)}
                    onKeyDown={closeOnEnter}
                    value={choice.id}
                  />
                ))}
              </fieldset>
            </div>
            {chosen?.editable ? (
              <div className={styles.words}>
                <TextField
                  defaultValue={
                    picked === defaultValue ? (defaultText ?? chosen.text) : chosen.text
                  }
                  key={chosen.id}
                  label="Flair text"
                  maxLength={FLAIR_TEXT_MAX}
                  name="flairText"
                  onKeyDown={closeOnEnter}
                />
              </div>
            ) : null}
            <MenuPanelFooter>
              <Button popoverTarget={id} popoverTargetAction="hide">
                Done
              </Button>
            </MenuPanelFooter>
          </>
        )}
      </MenuPanel>
    </div>
  )
}
