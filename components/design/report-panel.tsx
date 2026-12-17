/* oxlint-disable jsx-a11y/no-autofocus -- Done takes focus from the Report button it replaces */

import type { ReactNode } from 'react'

import { Button } from '@/components/design/button'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/menu-panel'
import { ReportForm } from '@/components/design/report-form'
import { SignInAgainBody } from '@/components/design/sign-in-again-panel'

import styles from './report-panel.module.css'

/** One reason a post or comment can be reported for. */
export interface ReportReason {
  /**
   * What the form sends as `reason`. The caller picks the format, such as `rule:No spam` for a
   * community rule and `site:Harassment` for one of Reddit's.
   */
  value: string
  /** The rule's name, as the reader sees it. */
  label: string
}

interface ReportPanelBaseProps {
  /** The panel's id, which the trigger points at. Build it from the post or comment, such as `report-abc123`. */
  id: string
  /** What is being reported, which picks the wording. It defaults to `post`. */
  subject?: 'post' | 'comment'
}

/** The props of every state but sign-in. */
export interface ReportPanelFormProps extends ReportPanelBaseProps {
  /**
   * Choosing is the form as it opens. Sending is Report pressed and the work running. Sent is
   * the thank-you line. Failed is the form again with a message.
   */
  state?: 'choosing' | 'failed' | 'sending' | 'sent'
  /** The community's name with its prefix, such as `r/PugLife`, for the heading of its rules. */
  communityName?: string
  /** The community's rules, offered first. Leave it empty for a community with none. */
  communityRules?: ReportReason[]
  /** Reddit's own rules, offered after the community's. */
  siteRules: ReportReason[]
  /** The reason picked so far, as a `ReportReason`'s `value`. It stays picked after a failure. */
  chosen?: string
  /**
   * A Server Action or an address for the form, so it works without script. A function runs once
   * per send, however fast Report is pressed twice. A string address can't be guarded before the
   * page leaves, so the server must accept a repeat of the same report.
   */
  action?: string | ((formData: FormData) => void | Promise<void>)
  /** Hidden inputs for the form, such as the post's or comment's name. */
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

const TITLE = {
  post: 'Report post',
  comment: 'Report comment',
} as const
const QUESTION = {
  post: 'Why are you reporting this post?',
  comment: 'Why are you reporting this comment?',
} as const
const SENT = {
  post: 'Thanks. We sent your report and hid this post for you.',
  comment: 'Thanks. We sent your report.',
} as const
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
        <label className={styles.option} key={reason.value}>
          <input
            className={styles.radio}
            defaultChecked={chosen === reason.value}
            disabled={locked && chosen !== reason.value}
            name="reason"
            required
            type="radio"
            value={reason.value}
          />
          <span className={styles.label}>{reason.label}</span>
        </label>
      ))}
    </div>
  )
}

/**
 * The report panel the "Report" row of a post or a comment opens. It is titled "Report post" or
 * "Report comment" for what it reports, and has one required group of radios, the community's
 * rules and then Reddit's, and Cancel and Report under it. It is a `MenuPanel`, so it is a sheet
 * at the bottom of the screen under 768px, over a dimmed page, and from 768px a panel in the
 * middle of the screen over the dimmed page. It renders the panel only: the trigger is a button
 * with `popoverTarget` set to `id`.
 *
 * It is a form, so it works without script, and the browser's own required check stops a send
 * with nothing picked. The reasons scroll inside the panel and the buttons stay in reach, in
 * portrait and on a phone turned sideways.
 *
 * The panel stays the same element through every state, so a state change never closes it. A
 * sending panel dims its radios and Report, and takes no second send; focus stays on whatever had
 * it, the picked radio or Report. Sent and failed are announced to screen readers, and Done takes
 * focus from Report when the thank-you line replaces the form. Without script, or when the panel
 * is closed while sending, nothing here shows the result: the caller shows it outside the panel.
 * A reader whose sign-in lacks the permission sees "sign in again" with the link the caller gives.
 *
 * @summary the report panel: pick a rule, then Report
 */
export function ReportPanel(props: ReportPanelProps) {
  const { id } = props
  const subject = props.subject ?? 'post'
  const form = props.state === 'sign-in' ? null : props
  const { action, chosen, communityName, error, fields } = form ?? {}
  const communityRules = form?.communityRules ?? []
  const siteRules = form?.siteRules ?? []
  const state = form?.state ?? props.state ?? 'choosing'
  const pending = state === 'sending'
  const noReasons = communityRules.length + siteRules.length === 0
  const showForm = state === 'choosing' || state === 'failed' || state === 'sending'
  return (
    <MenuPanel id={id} placement="centered" title={TITLE[subject]}>
      <MenuPanelText role="status">{state === 'sent' ? SENT[subject] : null}</MenuPanelText>
      {state === 'sent' ? (
        <MenuPanelFooter>
          <Button autoFocus popoverTarget={id} popoverTargetAction="hide">
            Done
          </Button>
        </MenuPanelFooter>
      ) : null}
      {props.state === 'sign-in' ? (
        <SignInAgainBody action="report" id={id} signInHref={props.signInHref} subject={subject} />
      ) : null}
      {showForm ? (
        <ReportForm
          action={action}
          className={pending ? `${styles.form} ${styles.pending}` : styles.form}
          locked={pending}
        >
          {fields}
          {pending ? <button aria-label="Report" disabled hidden type="submit" /> : null}
          <div className={styles.scroll}>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{QUESTION[subject]}</legend>
              <Choices
                chosen={chosen}
                label={`${communityName || 'Community'} rules`}
                labelId={`${id}-community`}
                locked={pending}
                reasons={communityRules}
              />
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
        </ReportForm>
      ) : null}
    </MenuPanel>
  )
}
