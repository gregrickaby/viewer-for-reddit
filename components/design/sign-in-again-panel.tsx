/* oxlint-disable jsx-a11y/no-autofocus -- Cancel takes focus only when an open report panel switches to this state, replacing the Report button */

import { Button, ButtonLink } from '@/components/design/button'
import { MenuPanel, MenuPanelFooter, MenuPanelText } from '@/components/design/menu-panel'

/** What the reader tried to do. Reddit asks for a permission that earlier sign-ins don't have. */
export type SignInAgainAction = 'hide' | 'report'

interface SignInAgainBodyProps {
  /** The panel's id, which Cancel closes. */
  id: string
  /** Hide or report, for the wording. */
  action: SignInAgainAction
  /** The sign-in address, kept as given, query string included. */
  signInHref: string
  /** What the reader is acting on, for the wording. Defaults to a post. */
  subject?: 'post' | 'comment'
}

/**
 * The inside of the "sign in again" state: one short explanation, then Cancel and a Sign in again
 * link. It sits inside a `MenuPanel`, so a panel can switch to it without closing.
 *
 * @summary the explanation and the Sign in again link
 */
export function SignInAgainBody({
  action,
  id,
  signInHref,
  subject = 'post',
}: SignInAgainBodyProps) {
  const noun = subject === 'comment' ? 'comments' : 'posts'
  return (
    <>
      <MenuPanelText>
        {`To ${action} ${noun}, sign in again. Reddit asks for one more permission, and your current sign-in doesn't include it.`}
      </MenuPanelText>
      <MenuPanelFooter>
        <Button autoFocus popoverTarget={id} popoverTargetAction="hide" variant="secondary">
          Cancel
        </Button>
        <ButtonLink href={signInHref}>Sign in again</ButtonLink>
      </MenuPanelFooter>
    </>
  )
}

interface SignInAgainPanelProps extends SignInAgainBodyProps {
  /** The panel's title. It defaults to `Hide post` or `Report post`. */
  title?: string
}

/**
 * A panel for a reader who signed in before Hide and Report needed a permission: it says so and
 * links to sign in again. It is the panel Hide opens for them, and the state `ReportPanel` shows
 * for the same reason.
 *
 * @summary the panel that asks the reader to sign in again
 */
export function SignInAgainPanel({ action, id, signInHref, title }: SignInAgainPanelProps) {
  return (
    <MenuPanel
      id={id}
      placement="centered"
      title={title ?? (action === 'hide' ? 'Hide post' : 'Report post')}
    >
      <SignInAgainBody action={action} id={id} signInHref={signInHref} />
    </MenuPanel>
  )
}
