import type { FormEventHandler, ReactNode, Ref } from 'react'

import { Button } from '@/components/design/ui/button'
import { TextField } from '@/components/design/ui/text-field'
import { TITLE_MAX, type PostField, type PostValues } from '@/lib/post-form'

import styles from './post-composer.module.css'

interface PostComposerProps {
  /** The form's action: a Server Action from `useActionState`, or an address. */
  action: string | ((formData: FormData) => void)
  onSubmit?: FormEventHandler<HTMLFormElement>
  ref?: Ref<HTMLFormElement>
  /** The community button, above the fields. */
  picker: ReactNode
  /** The community's name, or empty while none is picked. */
  sr: string
  /** What the community takes. */
  links?: boolean
  body?: 'optional' | 'required' | 'none'
  spoilers?: boolean
  /** Marks NSFW from the start, for a community that is all NSFW. */
  nsfw?: boolean
  /** What was typed before a refusal. */
  values?: PostValues
  /** A refusal, at its field, or under the form when it has none. */
  error?: { message: string; field: PostField | null }
  /** The post is on its way. */
  pending?: boolean
}

function Tag({
  about,
  checked,
  label,
  name,
}: Record<'about' | 'label' | 'name', string> & { checked: boolean }) {
  return (
    <label className={styles.tag}>
      <span>
        {label}
        <span className={styles.about}>{about}</span>
      </span>
      <input defaultChecked={checked} name={name} type="checkbox" />
    </label>
  )
}

/**
 * The create-post form, laid out as reddit.com's: the community, the title, the NSFW and spoiler
 * tags, a link and the body text. It is a native form, so it posts without script, and it only
 * displays: the page decides what a submit does. A community that takes no links or no text shows
 * no field for it.
 *
 * @summary the form for a new text or link post
 */
export function PostComposer({
  action,
  body = 'optional',
  error,
  links = true,
  nsfw = false,
  onSubmit,
  pending = false,
  picker,
  ref,
  spoilers = true,
  sr,
  values,
}: PostComposerProps) {
  const at = (field: PostField) => (error?.field === field ? error.message : undefined)
  return (
    <div className={styles.composer}>
      {picker}
      {at('sr') ? (
        <p className={styles.error} role="alert">
          {at('sr')}
        </p>
      ) : null}
      <form
        action={action}
        aria-busy={pending || undefined}
        aria-label="Create post"
        className={styles.form}
        onSubmit={onSubmit}
        ref={ref}
      >
        <input name="sr" type="hidden" value={sr} />
        <TextField
          defaultValue={values?.title}
          error={at('title')}
          label="Title"
          maxLength={TITLE_MAX}
          multiline
          name="title"
          required
          rows={1}
        />
        <details className={styles.tags} open={values?.nsfw || values?.spoiler || undefined}>
          <summary className={styles.summary}>Add tags</summary>
          <Tag
            about="Contains mature or adult content"
            checked={values?.nsfw ?? nsfw}
            label="Not Safe For Work (NSFW)"
            name="nsfw"
          />
          {spoilers ? (
            <Tag
              about="May ruin a surprise"
              checked={values?.spoiler ?? false}
              label="Spoiler"
              name="spoiler"
            />
          ) : null}
        </details>
        {links ? (
          <TextField
            defaultValue={values?.url}
            error={at('url')}
            label="Link URL"
            name="url"
            required={body === 'none'}
            type="url"
          />
        ) : null}
        {body !== 'none' ? (
          <TextField
            defaultValue={values?.text}
            error={at('text')}
            label={body === 'required' ? 'Body text' : 'Body text (optional)'}
            multiline
            name="text"
            required={body === 'required' && !links}
            rows={5}
          />
        ) : null}
        {error && error.field === null ? (
          <p className={styles.error} role="alert">
            {error.message}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button aria-disabled={pending || undefined} type="submit">
            {pending ? 'Posting…' : 'Post'}
          </Button>
        </div>
      </form>
    </div>
  )
}
