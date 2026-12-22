import type { ReactNode } from 'react'

import { Choice } from '@/components/design/ui/choice'

import styles from './theme-choice.module.css'

type ThemeValue = 'system' | 'light' | 'dark'

interface ThemeChoiceProps {
  /** The picked mode when the page loads. */
  value: ThemeValue
  /** The form field's name, shared by the three radios. */
  name: string
  /** Called with the mode a person picks. Without script the form posts it instead. */
  onChange?: (value: ThemeValue) => void
  /** The Save button, which the page shows only without script. */
  saveSlot?: ReactNode
}

const OPTIONS: ReadonlyArray<{ label: string; value: ThemeValue }> = [
  { label: 'Match my device', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
]

/**
 * The display mode group: a fieldset with the legend "Display mode" and three `Choice` radios,
 * "Match my device", "Light" and "Dark". They are native radios, so the form posts the picked
 * value under `name` without script and the arrow keys move the pick. It has no outer padding,
 * so it sits in the Settings page and in the quick settings menu alike.
 *
 * @summary the display mode radios: match my device, light or dark
 */
export function ThemeChoice({ name, onChange, saveSlot, value }: ThemeChoiceProps) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Display mode</legend>
      {OPTIONS.map((option) => (
        <Choice
          defaultChecked={option.value === value}
          key={option.value}
          label={option.label}
          name={name}
          onChange={onChange ? () => onChange(option.value) : undefined}
          value={option.value}
        />
      ))}
      {saveSlot ? <div className={styles.save}>{saveSlot}</div> : null}
    </fieldset>
  )
}
