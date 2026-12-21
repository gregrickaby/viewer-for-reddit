'use client'

import { Action } from '@/components/design/action'

import styles from './design-form.module.css'
import { useSave } from './use-save'

/**
 * The redesign's save button on today's save action. It reads "Saved" and is pressed once the
 * post is saved; pressing it again unsaves. Without JavaScript it posts the form.
 */
export function DesignSave({ fullname, saved }: { fullname: string; saved: boolean }) {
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
