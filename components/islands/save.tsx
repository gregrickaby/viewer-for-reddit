'use client'

import { Action } from '@/components/design/ui/action'
import { useSave } from '@/components/islands/hooks/use-save'

import styles from './form.module.css'

/**
 * The save button on a post. It reads "Saved" and is pressed once the
 * post is saved; pressing it again unsaves. Without JavaScript it posts the form.
 */
export function Save({ fullname, saved }: { fullname: string; saved: boolean }) {
  const { view, formProps } = useSave(saved)

  return (
    <form {...formProps} className={styles.form}>
      <input name="id" type="hidden" value={fullname} />
      <input name="saved" type="hidden" value={String(!view)} />
      <Action
        aria-label="Save"
        aria-pressed={view}
        data-dd-action-name="Save"
        icon={view ? 'saved-filled' : 'saved'}
        label={view ? 'Saved' : 'Save'}
        place="post"
        type="submit"
      />
    </form>
  )
}
