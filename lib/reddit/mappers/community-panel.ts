import 'server-only'

import { safeLinkUrl, safeMediaUrl } from '@/lib/media/url'
import { resolveRedditLink } from '@/lib/reddit/links'
import { isSubredditName, isUsername, memberDisplay, memberUsername } from '@/lib/reddit/names'
import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import { Widget, type RedditWidget } from '@/lib/reddit/schemas/community-panel'
import type { CommunityLink, CommunityRuleView, CommunityWidgetView } from '@/lib/view-models'

import { hexColor } from './shared'

export function mapRules(
  rules: { short_name: string; description_html?: string | null }[],
): CommunityRuleView[] {
  return rules.map((rule) => ({
    name: rule.short_name,
    description: sanitizeRedditHtml(rule.description_html),
  }))
}

/** A widget's address, which may be relative to reddit.com, as an app route or a safe outside link. */
function link(raw: string | null | undefined): CommunityLink | null {
  if (!raw) return null
  const safe = safeLinkUrl(URL.parse(raw.trim(), 'https://www.reddit.com')?.href)
  return safe ? resolveRedditLink(safe) : null
}

function mapWidget(widget: RedditWidget): CommunityWidgetView | null {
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
          link: link(picture ? button.linkUrl : button.url),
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
      // Emoji are written as `:name:`, and there is no picture to put in their place.
      const flairs = widget.order.flatMap((id) => {
        const label = widget.templates[id]?.text?.replace(/:[\w-]+:/g, '').trim()
        return label ? [label] : []
      })
      return flairs.length > 0 ? { kind: 'flair', title: widget.shortName ?? '', flairs } : null
    }
    case 'moderators': {
      const names = widget.mods.map((mod) => mod.name).filter(isUsername)
      return names.length > 0 ? { kind: 'moderators', title: 'Moderators', names } : null
    }
    case 'subreddit-rules':
      return { kind: 'rules' }
  }
}

/** The sidebar's widgets in Reddit's order, then the moderators, which Reddit lists apart. */
export function mapWidgets(response: {
  items: Record<string, unknown>
  layout: { sidebar: { order: string[] }; moderatorWidget?: string | null }
}): CommunityWidgetView[] {
  const { sidebar, moderatorWidget } = response.layout
  const order = moderatorWidget ? [...sidebar.order, moderatorWidget] : sidebar.order
  return order.flatMap((id) => {
    const parsed = Widget.safeParse(response.items[id])
    const view = parsed.success ? mapWidget(parsed.data) : null
    return view ? [view] : []
  })
}
