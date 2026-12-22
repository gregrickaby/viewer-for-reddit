import { Choice } from '@/components/design/ui/choice'

import styles from './theme-choice.module.css'

type ThemeValue = 'system' | 'light' | 'dark'

interface ThemeChoiceProps {
  /** The picked mode when the page loads. */
  value: ThemeValue
  /** The form field's name, shared by the three radios. */
  name: string
  /** Called with the mode a person picks. */
  onChange?: (value: ThemeValue) => void
  /**
   * Lets a plain form post a pick, for before scripts run: an unseen submit button of this name
   * covers each row and sends its mode. Leave it out once `onChange` can apply picks.
   */
  submitName?: string
}

const OPTIONS: ReadonlyArray<{ label: string; value: ThemeValue }> = [
  { label: 'Match my device', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
]

/**
 * The display mode group: a fieldset with the legend "Display mode" and three `Choice` radios,
 * "Match my device", "Light" and "Dark". They are native radios under `name`, so the arrow keys
 * move the pick. It has no outer padding,
 * so it sits in the Settings page and in the quick settings menu alike.
 *
 * @summary the display mode radios: match my device, light or dark
 */
export function ThemeChoice({ name, onChange, submitName, value }: ThemeChoiceProps) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Display mode</legend>
      {/* The form's default button, so Enter on a radio posts that radio and no row's mode. */}
      {submitName ? (
        <button aria-hidden="true" className="visually-hidden" tabIndex={-1} type="submit" />
      ) : null}
      {OPTIONS.map((option) => (
        <div className={styles.row} key={option.value}>
          <Choice
            defaultChecked={option.value === value}
            label={option.label}
            name={name}
            onChange={onChange ? () => onChange(option.value) : undefined}
            value={option.value}
          />
          {submitName ? (
            <button
              aria-hidden="true"
              className={styles.pick}
              name={submitName}
              tabIndex={-1}
              type="submit"
              value={option.value}
            />
          ) : null}
        </div>
      ))}
    </fieldset>
  )
}
