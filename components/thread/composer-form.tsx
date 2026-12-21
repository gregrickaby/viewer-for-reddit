import { editComment, postComment } from '@/app/actions/comments'
import { CommentBox } from '@/components/design/comment-box'
import styles from '@/components/islands/comment-composer.module.css'
import { COMMENT_MAX_CHARS, EDIT_HINT, placeholderFor } from '@/components/islands/composer-copy'
import { ShortcutTextarea } from '@/components/islands/shortcut-textarea'
import { Button } from '@/components/ui/button'
import { formAction } from '@/lib/actions/form-action'

export type CommentComposerProps =
  | { mode: 'reply'; parent: string; me: string; label: string }
  | { mode: 'edit'; thing: string; initial: string }

/**
 * The composer's markup as a Server Component, so a thread doesn't hydrate a composer for
 * every comment. A reply is the design `CommentBox`; an edit is a textarea with its own bar.
 * Both post to a Server Action without JavaScript.
 */
export function ComposerForm(props: CommentComposerProps) {
  if (props.mode === 'edit') {
    return (
      <form action={formAction(editComment)} className={styles.form}>
        <input name="thing" type="hidden" value={props.thing} />
        <label className="visually-hidden" htmlFor={`edit-${props.thing}`}>
          Edit comment
        </label>
        <ShortcutTextarea
          className={styles.text}
          defaultValue={props.initial}
          id={`edit-${props.thing}`}
          maxLength={COMMENT_MAX_CHARS}
          name="text"
          required
          rows={4}
        />
        <div className={styles.bar}>
          <span className={styles.hint}>{EDIT_HINT}</span>
          <Button size="sm" type="submit">
            Save edit
          </Button>
        </div>
      </form>
    )
  }

  return (
    <CommentBox
      action={formAction(postComment)}
      fields={<input name="parent" type="hidden" value={props.parent} />}
      id={`text-${props.parent}`}
      label={props.label}
      maxLength={COMMENT_MAX_CHARS}
      placeholder={placeholderFor(props.parent)}
      submitLabel={props.label}
    />
  )
}
