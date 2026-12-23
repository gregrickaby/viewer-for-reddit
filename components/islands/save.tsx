'use client'

import { Action } from '@/components/design/ui/action'
import { useSave } from '@/components/islands/hooks/use-save'

import styles from './form.module.css'

/**
 * The save button on a post. It reads "Saved" once the post is saved; pressing it again
 * unsaves. Its name is that text, so it has no pressed state, which would say it twice.
 * Without JavaScript it posts the form.
 */
export function Save({ fullname, saved }: { fullname: string; saved: boolean }) {
  const { view, formProps } = useSave(fullname, saved)
  const label = view ? 'Saved' : 'Save'

  return (
    <form {...formProps} className={styles.form}>
      <input name="id" type="hidden" value={fullname} />
      <input name="saved" type="hidden" value={String(!view)} />
      <Action
        // Named here too: a narrow card hides the label.
        aria-label={label}
        data-dd-action-name="Save"
        icon={view ? 'saved-filled' : 'saved'}
        label={label}
        place="post"
        type="submit"
      />
    </form>
  )
}
