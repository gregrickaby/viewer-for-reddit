import type { Route } from 'next'
import Link from 'next/link'
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'

import { Icon, type IconName } from '@/components/design/ui/icon'

import styles from './action.module.css'

interface ActionBaseProps {
  /**
   * Filled gray on a post, plain on a comment, a round 40px button in the site header, and a
   * round bordered 32px one on the sidebar's edge.
   */
  place: 'post' | 'comment' | 'header' | 'edge'
  /** Which icon to draw. Leave it out for a text-only action, such as Translate. */
  icon?: IconName
  /** Text next to the icon, such as a count or `Save`. */
  label?: string
  /**
   * The accessible name. Required when there is no visible label, and useful when the label is a
   * bare count.
   */
  'aria-label'?: string
  /** Hides it without JavaScript, for an action that only a script can carry out, such as Share. */
  scriptOnly?: boolean
}

type ButtonActionProps = ActionBaseProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children' | 'className'> & {
    href?: undefined
  }

type LinkActionProps = ActionBaseProps &
  Omit<
    AnchorHTMLAttributes<HTMLAnchorElement>,
    'aria-label' | 'children' | 'className' | 'href'
  > & {
    /** Makes the action a link, such as to a post's comments. */
    href: string
    /** The view transition types the link starts, such as `['nav-forward']`. */
    transitionTypes?: string[]
    /** Turns Next's prefetch off with `false`, for a link to the page it is on. */
    prefetch?: false
  }

/** A visible label, or an `aria-label`, must be there: a button or link needs a name. */
type ActionProps = (ButtonActionProps | LinkActionProps) &
  ({ label: string } | { 'aria-label': string })

/**
 * A small button for comments, save, share and more. Pass `href` to make it a link that looks
 * the same, such as the comments action on a feed post. An action with no visible label needs
 * an `aria-label`.
 *
 * @summary a small icon button or link with an optional label for post and comment actions
 */
export function Action(props: ActionProps) {
  const { icon, label, place, scriptOnly, ...rest } = props
  const className = `${styles.action} ${styles[place]}${scriptOnly ? ` ${styles.scriptOnly}` : ''}`
  const content = (
    <>
      {icon ? <Icon name={icon} size={place === 'header' ? 20 : 16} /> : null}
      {label ? <span>{label}</span> : null}
    </>
  )
  if (rest.href !== undefined) {
    const { href, ...anchor } = rest as LinkActionProps
    return (
      <Link className={className} href={href as Route} {...anchor}>
        {content}
      </Link>
    )
  }
  const { href: _href, type = 'button', ...button } = rest as ButtonActionProps
  return (
    <button className={className} type={type} {...button}>
      {content}
    </button>
  )
}
