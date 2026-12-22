import 'server-only'

import { safeLinkUrl, safeMediaUrl } from '@/lib/media/url'
import { resolveRedditLink } from '@/lib/reddit/links'
import { isSubredditName, isUsername, memberDisplay, memberUsername } from '@/lib/reddit/names'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import { Widget, type RedditWidget } from '@/lib/reddit/schemas/community-panel'
import type {
  CommunityBookmark,
  CommunityLink,
  CommunityRuleView,
  CommunityWidgetView,
} from '@/lib/view-models'

import { hexColor, postFlairFrom, withTemplate } from './shared'

export function mapRules(
  rules: { short_name: string; description_html?: string | null }[],
): CommunityRuleView[] {
  return rules.map((rule) => ({
    name: rule.short_name,
    description: sanitizeRedditHtml(rule.description_html),
  }))
}

/** A community's home or one of its listings. */
const COMMUNITY_PAGE = /^\/r\/[^/]+(?:\/(?:best|hot|new|top|rising|controversial|gilded))?\/?$/i

/** A widget's address, which may be relative to reddit.com, as an app route or a safe outside link. */
function link(raw: string | null | undefined): CommunityLink | null {
  if (!raw) return null
  const safe = safeLinkUrl(URL.parse(raw.trim(), 'https://www.reddit.com')?.href)
  return safe ? resolveRedditLink(safe) : null
}

/**
 * A menu or button link. One to a community's page on old.reddit.com asks for the old site, so it
 * stays outside.
 */
function namedLink(raw: string | null | undefined): CommunityLink | null {
  const url = raw ? URL.parse(raw.trim(), 'https://www.reddit.com') : null
  if (url?.hostname !== 'old.reddit.com' || !COMMUNITY_PAGE.test(url.pathname)) return link(raw)
  url.protocol = 'https:'
  return { href: url.href, internal: false }
}

/** The topbar's menu, which the panel shows as the community's bookmarks. */
interface MenuView {
  kind: 'menu'
  items: CommunityBookmark[]
}

export type PanelWidget = CommunityWidgetView | MenuView

function menuLinks(entries: { text: string; url: string }[]) {
  return entries.flatMap(({ text, url }) => {
    const resolved = namedLink(url)
    return resolved ? [{ text, link: resolved }] : []
  })
}

function mapWidget(widget: RedditWidget): PanelWidget | null {
  switch (widget.kind) {
    case 'textarea':
    case 'custom': {
      const html = sanitizeRedditHtml(widget.textHtml)
      return html ? { kind: 'text', title: widget.shortName ?? '', html } : null
    }
    case 'button': {
      const buttons = widget.buttons.map((button) => {
        const picture = button.kind === 'image'
        const image = picture ? safeMediaUrl(button.url) : null
        return {
          text: button.text,
          link: namedLink(picture ? button.linkUrl : button.url),
          image,
          width: image ? (button.width ?? null) : null,
          height: image ? (button.height ?? null) : null,
        }
      })
      return buttons.length > 0
        ? {
            kind: 'buttons',
            title: widget.shortName ?? '',
            description: sanitizeRedditHtml(widget.descriptionHtml),
            buttons,
          }
        : null
    }
    case 'image': {
      const images = widget.data.flatMap((picture) => {
        const src = safeMediaUrl(picture.url)
        if (!src) return []
        return [
          {
            src,
            width: picture.width ?? null,
            height: picture.height ?? null,
            link: link(picture.linkUrl),
          },
        ]
      })
      return images.length > 0 ? { kind: 'images', title: widget.shortName ?? '', images } : null
    }
    case 'community-list': {
      const communities = widget.data.flatMap((entry) => {
        if (!isSubredditName(entry.name)) return []
        const detail = 'subscribers' in entry ? entry : null
        return [
          {
            name: memberUsername(entry.name) ?? entry.name,
            kind: memberUsername(entry.name) ? ('user' as const) : ('community' as const),
            href: memberDisplay(entry.name).href,
            icon: safeMediaUrl(detail?.communityIcon) ?? safeMediaUrl(detail?.iconUrl),
            color: hexColor(detail?.primaryColor),
            members: detail?.subscribers ?? null,
            nsfw: detail?.isNSFW ?? false,
          },
        ]
      })
      return communities.length > 0
        ? { kind: 'communities', title: widget.shortName ?? '', communities }
        : null
    }
    case 'calendar': {
      const { showDescription, showLocation } = widget.configuration
      const events = widget.data.map((event) => ({
        title: event.title,
        startUtc: event.startTime ?? null,
        allDay: event.allDay ?? false,
        location: showLocation === false ? null : event.location || null,
        description: showDescription === false ? null : event.description || null,
      }))
      return events.length > 0 ? { kind: 'calendar', title: widget.shortName ?? '', events } : null
    }
    case 'post-flair': {
      const flairs = widget.order.flatMap((id) => {
        const template = widget.templates[id]
        const flair = withTemplate(
          postFlairFrom(
            template?.text,
            template?.backgroundColor,
            template?.textColor,
            template?.richtext,
          ),
          id,
        )
        return flair ? [flair] : []
      })
      return flairs.length > 0 ? { kind: 'flair', title: widget.shortName ?? '', flairs } : null
    }
    case 'moderators': {
      const names = widget.mods.map((mod) => mod.name).filter(isUsername)
      return names.length > 0 ? { kind: 'moderators', title: 'Moderators', names } : null
    }
    case 'subreddit-rules':
      return { kind: 'rules' }
    case 'menu': {
      const items = widget.data.flatMap((entry): CommunityBookmark[] => {
        if ('url' in entry) return menuLinks([entry])
        const children = menuLinks(entry.children)
        return children.length > 0 ? [{ text: entry.text, children }] : []
      })
      return items.length > 0 ? { kind: 'menu', items } : null
    }
  }
}

/** The topbar's menu, then the sidebar's widgets in Reddit's order, then the moderators, which Reddit lists apart. */
export function mapWidgets(response: {
  items: Record<string, unknown>
  layout: {
    topbar?: { order: string[] }
    sidebar: { order: string[] }
    moderatorWidget?: string | null
  }
}): PanelWidget[] {
  const { topbar, sidebar, moderatorWidget } = response.layout
  // Only the menu is taken from the topbar.
  const menus = (topbar?.order ?? []).filter(
    (id) => Widget.safeParse(response.items[id]).data?.kind === 'menu',
  )
  const order = [...menus, ...sidebar.order, ...(moderatorWidget ? [moderatorWidget] : [])]
  return order.flatMap((id) => {
    const parsed = Widget.safeParse(response.items[id])
    const view = parsed.success ? mapWidget(parsed.data) : null
    return view ? [view] : []
  })
}
