'use client'

import { useOptimistic, useRef, useState } from 'react'

import { setMembership } from '@/app/actions/multis'
import { AddToFeedMenu } from '@/components/design/feed/add-to-feed-menu'
import { Button } from '@/components/design/ui/button'
import { Checkbox } from '@/components/design/ui/checkbox'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'

import { focusAfterRow } from './focus-after-row'

interface FeedMemberToggleProps {
  /** The custom feed's URL name. */
  multi: string
  /** The member name: a community, or `u_<username>` for a person. */
  subreddit: string
  /** How the member reads, such as `u/spez`. Defaults to `r/<subreddit>`. */
  memberLabel?: string
  member: boolean
  /** The feed's name as the reader knows it. */
  label: string
}

/** One form that adds or removes a member, flipping at once and settling on Reddit's answer. */
function useMembership({
  member,
  label,
  memberLabel,
  onSaved,
}: Pick<FeedMemberToggleProps, 'member' | 'label'> & {
  memberLabel: string
  onSaved?: () => void
}) {
  const [confirmed, setConfirmed] = useState(member)
  const [view, setView] = useOptimistic(confirmed)

  const { formProps, isPending } = useEnhancedForm(setMembership, {
    transitionType: 'list-change',
    optimistic: (formData) => setView(formData.get('member') === 'true'),
    success: (result) => {
      onSaved?.()
      return result.data.member
        ? `Added ${memberLabel} to ${label}`
        : `Removed ${memberLabel} from ${label}`
    },
    settled: (result) => {
      if (result.ok) setConfirmed(result.data.member)
    },
  })
  return { formProps, isPending, view }
}

function Fields({
  multi,
  subreddit,
  view,
}: Pick<FeedMemberToggleProps, 'multi' | 'subreddit'> & { view: boolean }) {
  return (
    <>
      <input name="multi" type="hidden" value={multi} />
      <input name="subreddit" type="hidden" value={subreddit} />
      <input name="member" type="hidden" value={String(!view)} />
    </>
  )
}

/** An Add or Remove button of the editor's rows, in a form of its own. */
export function FeedMemberButton(props: FeedMemberToggleProps) {
  const memberLabel = props.memberLabel ?? `r/${props.subreddit}`
  const form = useRef<HTMLFormElement>(null)
  const { formProps, isPending, view } = useMembership({
    ...props,
    memberLabel,
    // The row leaves its list with the pressed button, unless the reader has moved on.
    onSaved: () => {
      if (form.current?.contains(document.activeElement)) focusAfterRow(form.current)
    },
  })
  return (
    <form {...formProps} ref={form}>
      <Fields multi={props.multi} subreddit={props.subreddit} view={view} />
      <Button
        aria-busy={isPending || undefined}
        aria-label={`${view ? 'Remove' : 'Add'} ${memberLabel} ${view ? 'from' : 'to'} ${props.label}`}
        size="sm"
        type="submit"
        variant={view ? 'secondary' : 'primary'}
      >
        {view ? 'Remove' : 'Add'}
      </Button>
    </form>
  )
}

interface Feed {
  /** The custom feed's URL name. */
  name: string
  /** The feed's name as the reader knows it. */
  label: string
  member: boolean
}

/** A tick's saved state, and the server value it was last read against. */
interface Tick {
  server: boolean
  saved: boolean
}

const NONE_PRESSED: ReadonlyMap<string, boolean> = new Map()

function serverTick({ name, member }: Feed): [string, Tick] {
  return [name, { server: member, saved: member }]
}

/** The pressed tick's `feed` pair, such as `news:true`: the feed and the state wanted. */
function pressedTick(formData: FormData): [string, boolean] {
  const [name = '', member] = String(formData.get('feed')).split(':')
  return [name, member === 'true']
}

/**
 * The "+ Multi" menu: one form around a tick per custom feed, so a tick saves without script and
 * the menu stays open. Each tick flips and reads as busy on its own.
 */
export function FeedMemberMenu({
  feeds,
  label,
  size,
  subreddit,
}: {
  feeds: Feed[]
  /** How the member reads, such as `r/pics` or `u/spez`. */
  label: string
  size?: 'default' | 'sm'
  /** The member name: a community, or `u_<username>` for a person. */
  subreddit: string
}) {
  const [ticks, setTicks] = useState(() => new Map(feeds.map(serverTick)))
  // A membership the server now reports differently replaces what was saved here.
  const changed = feeds.filter((feed) => ticks.get(feed.name)?.server !== feed.member)
  if (changed.length > 0) setTicks((all) => new Map([...all, ...changed.map(serverTick)]))

  const [pressed, press] = useOptimistic(NONE_PRESSED, (all, [name, member]: [string, boolean]) =>
    new Map(all).set(name, member),
  )

  const { formProps } = useEnhancedForm(setMembership, {
    transitionType: 'list-change',
    optimistic: (formData) => press(pressedTick(formData)),
    success: (result, formData) => {
      const [name] = pressedTick(formData)
      const feed = feeds.find((item) => item.name === name)!.label
      return result.data.member ? `Added ${label} to ${feed}` : `Removed ${label} from ${feed}`
    },
    settled: (result, formData) => {
      if (!result.ok) return
      const [name] = pressedTick(formData)
      const saved = result.data.member
      setTicks((all) => new Map(all).set(name, { ...all.get(name)!, saved }))
    },
  })

  return (
    <AddToFeedMenu
      {...formProps}
      empty={feeds.length === 0}
      fields={<input name="subreddit" type="hidden" value={subreddit} />}
      label={label}
      manageHref="/multis"
      size={size}
    >
      {feeds.map((feed) => {
        const on = pressed.get(feed.name) ?? ticks.get(feed.name)?.saved ?? feed.member
        return (
          <li key={feed.name}>
            <Checkbox
              aria-busy={pressed.has(feed.name) || undefined}
              checked={on}
              label={feed.label}
              name="feed"
              value={`${feed.name}:${!on}`}
            />
          </li>
        )
      })}
    </AddToFeedMenu>
  )
}
