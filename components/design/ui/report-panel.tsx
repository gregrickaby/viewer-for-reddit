/* oxlint-disable jsx-a11y/no-autofocus -- Done takes focus from the Report button it replaces */

import type { ReactNode } from 'react'

import { SignInAgainBody } from '@/components/design/shell/sign-in-again-panel'
import { Button } from '@/components/design/ui/button'
import { Choice } from '@/components/design/ui/choice'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/ui/menu-panel'

import styles from './report-panel.module.css'

/** One reason a post can be reported for. */
export interface ReportReason {
  /** What the form sends as `reason`. The caller picks the format, such as `site:Harassment`. */
  value: string
  /** The rule's name, as the reader sees it. */
  label: string
}

interface ReportPanelBaseProps {
  /** The panel's id, which the trigger points at. Build it from the post, such as `report-abc123`. */
  id: string
}

/** The props of every state but sign-in. */
export interface ReportPanelFormProps extends ReportPanelBaseProps {
  /**
   * Choosing is the form as it opens. Sending is Report pressed and the work running. Sent is
   * the thank-you line. Failed is the form again with a message.
   */
  state?: 'choosing' | 'failed' | 'sending' | 'sent'
  /** Reddit's own rules. */
  siteRules: ReportReason[]
  /** The reason picked so far, as a `ReportReason`'s `value`. It stays picked after a failure. */
  chosen?: string
  /** Hidden inputs for the form, such as the post's name. */
  fields?: ReactNode
  /** Says why sending failed, in a line over the buttons. */
  error?: string
  signInHref?: undefined
}

interface ReportPanelSignInProps extends ReportPanelBaseProps {
  /** The reader's sign-in doesn't include the permission Report needs: ask them to sign in again. */
  state: 'sign-in'
  /** The sign-in address, kept as given, query string included. */
  signInHref: string
}

type ReportPanelProps = ReportPanelFormProps | ReportPanelSignInProps

const TITLE = 'Report post'
const QUESTION = 'Why are you reporting this post?'
const SENT = 'Thanks. We sent your report and hid this post for you.'
const FAILED = "Couldn't send your report. Try again."

function Choices({
  chosen,
  label,
  locked,
  labelId,
  reasons,
}: {
  chosen?: string
  label: string
  /** Sending: only the chosen radio stays enabled, so focus stays and nothing else can be picked. */
  locked: boolean
  labelId: string
  reasons: ReportReason[]
}) {
  if (reasons.length === 0) return null
  return (
    <div aria-labelledby={labelId} role="group">
      <p className={styles.group} id={labelId}>
        {label}
      </p>
      {reasons.map((reason) => (
        <Choice
          defaultChecked={chosen === reason.value}
          disabled={locked && chosen !== reason.value}
          key={reason.value}
          label={reason.label}
          name="reason"
          required
          value={reason.value}
        />
      ))}
    </div>
  )
}

/**
 * The report panel the "Report" row of a post opens. It is titled "Report post" and has one
 * required group of radios, Reddit's rules, and Cancel and Report under it. It is a `MenuPanel`,
 * so it is a sheet at the bottom of the screen under 768px, over a dimmed page, and from 768px a
 * panel in the middle of the screen over the dimmed page. It renders the panel only: the trigger
 * is a button with `popoverTarget` set to `id`.
 *
 * The browser's own required check stops a send with nothing picked. The caller answers the
 * form's submit. The reasons scroll inside the panel and the buttons stay in reach, in portrait
 * and on a phone turned sideways.
 *
 * The panel stays the same element through every state, so a state change never closes it. A
 * sending panel dims its radios and Report, and takes no second send; focus stays on whatever had
 * it, the picked radio or Report. Sent and failed are announced to screen readers, and Done takes
 * focus from Report when the thank-you line replaces the form. When the panel is closed while
 * sending, nothing here shows the result: the caller shows it outside the panel. A reader whose
 * sign-in lacks the permission sees "sign in again" with the link the caller gives.
 *
 * @summary the report panel: pick a rule, then Report
 */
export function ReportPanel(props: ReportPanelProps) {
  const { id } = props
  const form = props.state === 'sign-in' ? null : props
  const { chosen, error, fields } = form ?? {}
  const siteRules = form?.siteRules ?? []
  const state = form?.state ?? props.state ?? 'choosing'
  const pending = state === 'sending'
  const noReasons = siteRules.length === 0
  const showForm = state === 'choosing' || state === 'failed' || state === 'sending'
  return (
    <MenuPanel id={id} placement="centered" title={TITLE}>
      <MenuPanelText role="status">{state === 'sent' ? SENT : null}</MenuPanelText>
      {state === 'sent' ? (
        <MenuPanelFooter>
          <Button autoFocus popoverTarget={id} popoverTargetAction="hide">
            Done
          </Button>
        </MenuPanelFooter>
      ) : null}
      {props.state === 'sign-in' ? (
        <SignInAgainBody action="report" id={id} signInHref={props.signInHref} />
      ) : null}
      {showForm ? (
        <form className={pending ? `${styles.form} ${styles.pending}` : styles.form}>
          {fields}
          {pending ? <button aria-label="Report" disabled hidden type="submit" /> : null}
          <div className={styles.scroll}>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{QUESTION}</legend>
              <Choices
                chosen={chosen}
                label="Reddit rules"
                labelId={`${id}-site`}
                locked={pending}
                reasons={siteRules}
              />
            </fieldset>
          </div>
          {state === 'failed' ? (
            <p className={styles.error} role="alert">
              {error || FAILED}
            </p>
          ) : null}
          <MenuPanelFooter>
            <Button popoverTarget={id} popoverTargetAction="hide" variant="secondary">
              Cancel
            </Button>
            <Button
              aria-busy={pending || undefined}
              aria-disabled={pending || undefined}
              disabled={noReasons}
              type={pending ? 'button' : 'submit'}
            >
              Report
            </Button>
          </MenuPanelFooter>
        </form>
      ) : null}
    </MenuPanel>
  )
}
