'use client'

import styles from './save-button.module.css'
import { useSave } from './use-save'

/** Save and unsave: the same optimistic pattern as voting, with a boolean. */
export function SaveButton({
  fullname,
  iconOnly = false,
  saved,
}: {
  fullname: string
  /** Shows only the icon, with the label as a tooltip and for screen readers. */
  iconOnly?: boolean
  saved: boolean
}) {
  const { view, formProps } = useSave(saved)

  const label = view ? 'Saved' : 'Save'

  return (
    <form {...formProps} className={styles.root}>
      <input name="id" type="hidden" value={fullname} />
      <input name="saved" type="hidden" value={String(!view)} />
      <button
        aria-pressed={view}
        className={styles.button}
        title={iconOnly ? label : undefined}
        type="submit"
      >
        <svg aria-hidden="true" focusable="false" height="16" viewBox="0 0 20 20" width="16">
          <path d="M5 3h10v14l-5-4-5 4z" />
        </svg>
        <span className={iconOnly ? 'visually-hidden' : undefined}>{label}</span>
      </button>
    </form>
  )
}
