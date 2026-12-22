/* oxlint-disable nextjs/no-img-element -- a widget's picture is Reddit's own file, at the sidebar's width */
import type { Route } from 'next'
import Link from 'next/link'
import { useId, type ReactNode } from 'react'

import { CommunityRow } from '@/components/design/community/community-row'
import { FlairParts } from '@/components/design/people/author-marks'
import { Avatar } from '@/components/design/people/avatar'
import { ButtonLink } from '@/components/design/ui/button'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { Icon } from '@/components/design/ui/icon'
import { NsfwMark } from '@/components/design/ui/nsfw-mark'
import { RedditHtml } from '@/components/reddit-html'
import { absoluteTime, compactNumber, dateOnly, isoTime, taglineOf } from '@/lib/format'
import { flairHref } from '@/lib/url-state'
import type {
  CommunityBookmark,
  CommunityLink,
  CommunityPanelView,
  CommunityRuleView,
  CommunityWidgetView,
  FlairView,
  SafeHtml,
} from '@/lib/view-models'

import styles from './community-sidebar.module.css'

const VISIBILITY = { public: 'Public', restricted: 'Restricted', private: 'Private' }

/** A section under its own heading, or without one for a box that has no title. */
function Section({ children, title }: { children: ReactNode; title: string }) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={styles.section}>
      {title ? (
        <h2 className={styles.heading} id={id}>
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  )
}

function Html({ html }: { html: SafeHtml }) {
  return (
    <div className={styles.html}>
      <FormattedText>
        <RedditHtml html={html} />
      </FormattedText>
    </div>
  )
}

/** An app route navigates in the app; an outside address opens in a new tab. */
function WidgetLink({ children, link }: { children: ReactNode; link: CommunityLink }) {
  return link.internal ? (
    <Link className={styles.link} href={link.href as Route}>
      {children}
    </Link>
  ) : (
    <a
      className={styles.link}
      href={link.href}
      rel="noopener noreferrer nofollow ugc"
      target="_blank"
    >
      {children}
    </a>
  )
}

/** A full-width gray pill, the look of a community's bookmarks. */
function Pill({ link, text }: { link: CommunityLink; text: string }) {
  return (
    <span className={styles.button}>
      <ButtonLink
        href={link.href}
        variant="secondary"
        {...(link.internal ? {} : { rel: 'noopener noreferrer nofollow ugc', target: '_blank' })}
      >
        {text}
      </ButtonLink>
    </span>
  )
}

/** The community's menu: its links, with each submenu opening in place. */
function Bookmarks({ items }: { items: CommunityBookmark[] }) {
  return (
    <Section title="Community bookmarks">
      <ul className={styles.stack}>
        {items.map((item, index) => (
          <li key={index}>
            {'link' in item ? (
              <Pill link={item.link} text={item.text} />
            ) : (
              <details>
                <summary className={styles.submenu}>
                  {item.text}
                  <span aria-hidden="true" className={styles.chevron}>
                    <Icon name="chevron-down" size={16} />
                  </span>
                </summary>
                <ul className={`${styles.stack} ${styles.entries}`}>
                  {item.children.map((child, at) => (
                    <li key={at}>
                      <Pill link={child.link} text={child.text} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** A post flair as a link to the community's posts with it, in the flair's own colors. */
function FlairChip({
  active,
  community,
  flair,
}: {
  active: string | null
  community: string
  flair: FlairView
}) {
  const href = flair.filter ? flairHref(community, flair.filter) : null
  const tone = flair.backgroundColor
    ? flair.textColor === 'dark'
      ? styles.chipDark
      : styles.chipLight
    : ''
  const props = {
    className: `${styles.chip} ${tone}`,
    style: flair.backgroundColor ? { backgroundColor: flair.backgroundColor } : undefined,
  }
  return href ? (
    <Link
      {...props}
      aria-current={flair.filter === active ? 'page' : undefined}
      href={href as Route}
      prefetch={false}
    >
      <FlairParts parts={flair.parts} />
    </Link>
  ) : (
    <span {...props}>
      <FlairParts parts={flair.parts} />
    </span>
  )
}

function Picture({
  alt,
  blurred,
  height,
  src,
  width,
}: {
  alt: string
  blurred: boolean
  height: number | null
  src: string
  width: number | null
}) {
  return (
    <span className={styles.picture}>
      <img
        alt={alt}
        className={blurred ? styles.blurred : undefined}
        height={height ?? undefined}
        loading="lazy"
        src={src}
        width={width ?? undefined}
      />
    </span>
  )
}

function Rules({ rules, title }: { rules: CommunityRuleView[]; title: string }) {
  if (rules.length === 0) return null
  return (
    <Section title={title}>
      <ol className={styles.rules}>
        {rules.map((rule, index) => {
          const row = (
            <>
              <span className={styles.number}>{index + 1}</span>
              <span className={styles.ruleName}>{rule.name}</span>
            </>
          )
          return (
            // Two rules can share a name.
            <li key={index}>
              {rule.description ? (
                <details>
                  <summary className={styles.rule}>
                    {row}
                    <span aria-hidden="true" className={styles.chevron}>
                      <Icon name="chevron-down" size={16} />
                    </span>
                  </summary>
                  <div className={styles.ruleText}>
                    <Html html={rule.description} />
                  </div>
                </details>
              ) : (
                <div className={styles.rule}>{row}</div>
              )}
            </li>
          )
        })}
      </ol>
    </Section>
  )
}

function Widget({
  activeFlair,
  blurNsfw,
  community,
  communityJoin,
  nsfw,
  widget,
}: {
  activeFlair: string | null
  /** The community's name. */
  community: string
  blurNsfw: boolean
  nsfw: boolean
  communityJoin?: (name: string, kind: 'community' | 'user') => ReactNode
  widget: Exclude<CommunityWidgetView, { kind: 'rules' }>
}) {
  const blurred = blurNsfw && nsfw
  switch (widget.kind) {
    case 'text':
      return (
        <Section title={widget.title}>
          <Html html={widget.html} />
        </Section>
      )
    case 'buttons':
      return (
        <Section title={widget.title}>
          {widget.description ? <Html html={widget.description} /> : null}
          <ul className={styles.stack}>
            {widget.buttons.map((button, index) => {
              if (!button.link) return null
              return (
                <li key={index}>
                  {button.image ? (
                    <WidgetLink link={button.link}>
                      <Picture
                        alt={button.text}
                        blurred={blurred}
                        height={button.height}
                        src={button.image}
                        width={button.width}
                      />
                    </WidgetLink>
                  ) : (
                    <Pill link={button.link} text={button.text} />
                  )}
                </li>
              )
            })}
          </ul>
        </Section>
      )
    case 'images':
      return (
        <Section title={widget.title}>
          <ul className={styles.stack}>
            {widget.images.map((image, index) => {
              const picture = (
                <Picture
                  alt={image.link ? `${widget.title || 'Picture'} ${index + 1}` : ''}
                  blurred={blurred}
                  height={image.height}
                  src={image.src}
                  width={image.width}
                />
              )
              return (
                <li key={index}>
                  {image.link ? <WidgetLink link={image.link}>{picture}</WidgetLink> : picture}
                </li>
              )
            })}
          </ul>
        </Section>
      )
    case 'communities':
      return (
        <Section title={widget.title}>
          <ul className={styles.rows}>
            {widget.communities.map((community) => (
              <CommunityRow
                blurred={blurred || (blurNsfw && community.nsfw)}
                color={community.color}
                href={community.href}
                join={communityJoin?.(community.name, community.kind)}
                key={community.href}
                members={community.members}
                name={community.name}
                nsfw={community.nsfw}
                panel
                person={community.kind === 'user'}
                src={community.icon}
              />
            ))}
          </ul>
        </Section>
      )
    case 'calendar':
      return (
        <Section title={widget.title}>
          <ul className={styles.stack}>
            {widget.events.map((event, index) => (
              <li key={index}>
                <p className={styles.strong}>{event.title}</p>
                {event.startUtc === null ? null : (
                  <p>
                    <time dateTime={isoTime(event.startUtc)}>
                      {event.allDay ? dateOnly(event.startUtc) : absoluteTime(event.startUtc)}
                    </time>
                  </p>
                )}
                {event.location ? <p>{event.location}</p> : null}
                {event.description ? <p>{event.description}</p> : null}
              </li>
            ))}
          </ul>
        </Section>
      )
    case 'flair':
      return (
        <Section title={widget.title}>
          <ul className={styles.flairs}>
            {widget.flairs.map((flair, index) => (
              <li key={index}>
                <FlairChip active={activeFlair} community={community} flair={flair} />
              </li>
            ))}
          </ul>
        </Section>
      )
    case 'moderators':
      return (
        <Section title={widget.title}>
          <ul className={styles.stack}>
            {widget.names.map((name) => (
              <li key={name}>
                <Link className={styles.link} href={`/user/${name}` as Route}>
                  u/{name}
                </Link>
              </li>
            ))}
          </ul>
          <span className={`${styles.button} ${styles.all}`}>
            <ButtonLink
              href={`https://www.reddit.com/mod/${community}/moderators/`}
              rel="noopener noreferrer nofollow ugc"
              target="_blank"
              variant="secondary"
            >
              View All Moderators
            </ButtonLink>
          </span>
        </Section>
      )
  }
}

/**
 * A community's sidebar, as a complementary landmark named "Community information": its name
 * and Join slot, title, description, created date, who can see it, members, the rules as native
 * `details`, and the community's own boxes in Reddit's order. The rules go where Reddit's rules
 * box is, or first when there is none.
 *
 * @summary a community's facts, rules and own boxes, beside a post or feed
 */
export function CommunitySidebar({
  activeFlair = null,
  blurNsfw = false,
  communityJoin,
  join,
  panel,
  userFlair,
}: {
  /** The reader's own flair block, under the community's facts. */
  userFlair?: ReactNode
  /** The flair the page is filtered by, marked as current among the flairs. */
  activeFlair?: string | null
  /** The reader's blur setting: NSFW pictures are blurred. */
  blurNsfw?: boolean
  /** The Join button of a related community. Without it the rows have none. */
  communityJoin?: (name: string, kind: 'community' | 'user') => ReactNode
  /** The community's own Join button. */
  join?: ReactNode
  /** What to show, with Reddit's HTML already made safe and its addresses checked. */
  panel: CommunityPanelView
}) {
  const id = useId()
  const person = panel.kind === 'user'
  const prefix = person ? 'u/' : 'r/'
  const title = taglineOf(panel.title, panel.name)
  const rulesTitle = `${prefix}${panel.name} rules`
  const placed = panel.widgets.some((widget) => widget.kind === 'rules')
  const widgets: CommunityWidgetView[] = placed
    ? panel.widgets
    : [{ kind: 'rules' }, ...panel.widgets]

  return (
    <aside aria-label="Community information" className={styles.root}>
      <section aria-labelledby={id} className={styles.section}>
        <div className={styles.identity}>
          {panel.icon ? (
            <Avatar blurred={blurNsfw && panel.nsfw} size={32} src={panel.icon} />
          ) : null}
          <h2 className={styles.name} id={id}>
            <Link className={styles.link} href={panel.href as Route}>
              {prefix}
              {panel.name}
            </Link>
          </h2>
          {join ? <div className={styles.join}>{join}</div> : null}
        </div>
        {title ? <p className={styles.title}>{title}</p> : null}
        {panel.description ? <p className={styles.description}>{panel.description}</p> : null}
        <ul className={styles.facts}>
          <li>
            Created <time dateTime={isoTime(panel.createdUtc)}>{dateOnly(panel.createdUtc)}</time>
          </li>
          {panel.visibility ? <li>{VISIBILITY[panel.visibility]}</li> : null}
          {panel.quarantined ? <li>Quarantined</li> : null}
          {panel.nsfw ? (
            <li>
              <NsfwMark />
            </li>
          ) : null}
        </ul>
        {/* A profile's count is its followers, which Reddit leaves at 0 for most people. */}
        {panel.members !== null && !person ? (
          <p className={styles.members}>
            <span className={styles.count}>{compactNumber(panel.members)}</span>{' '}
            {panel.members === 1 ? 'member' : 'members'}
          </p>
        ) : null}
      </section>
      {userFlair ? <Section title="User flair">{userFlair}</Section> : null}
      {panel.bookmarks?.length ? <Bookmarks items={panel.bookmarks} /> : null}
      {widgets.map((widget, index) =>
        widget.kind === 'rules' ? (
          <Rules key="rules" rules={panel.rules} title={rulesTitle} />
        ) : (
          <Widget
            activeFlair={activeFlair}
            blurNsfw={blurNsfw}
            community={panel.name}
            communityJoin={communityJoin}
            key={index}
            nsfw={panel.nsfw}
            widget={widget}
          />
        ),
      )}
    </aside>
  )
}
