import type { ReactNode } from 'react'
import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import * as commentResults from '@/components/design/comments/comment-search-results.stories'
import * as commentSearch from '@/components/design/comments/comment-search.stories'
import * as threadSummary from '@/components/design/comments/thread-summary.stories'
import * as highlights from '@/components/design/community/community-highlights.stories'
import * as sidebar from '@/components/design/community/community-sidebar.stories'
import * as community from '@/components/design/community/community.stories'
import * as postingRules from '@/components/design/community/posting-rules.stories'
import * as userFlair from '@/components/design/community/user-flair.stories'
import * as feedHeader from '@/components/design/feed/custom-feed-header.stories'
import * as recentPosts from '@/components/design/feed/recent-posts.stories'
import * as liveUpdate from '@/components/design/live/live-update.stories'
import * as avatar from '@/components/design/people/avatar.stories'
import * as communityPicker from '@/components/design/post/community-picker.stories'
import * as compactCard from '@/components/design/post/compact-post-card.stories'
import * as embed from '@/components/design/post/embed-preview.stories'
import * as flairPicker from '@/components/design/post/flair-picker.stories'
import * as hiddenPost from '@/components/design/post/hidden-post.stories'
import * as liveVersion from '@/components/design/post/live-version-link.stories'
import * as mediaPicker from '@/components/design/post/media-picker.stories'
import { PostCard } from '@/components/design/post/post-card'
import * as composer from '@/components/design/post/post-composer.stories'
import * as filterBox from '@/components/design/search/filter-box.stories'
import * as settings from '@/components/design/settings/settings-section.stories'
import * as breadcrumb from '@/components/design/shell/breadcrumb.stories'
import * as createLink from '@/components/design/shell/create-link.stories'
import * as navFilter from '@/components/design/shell/nav-filter.stories'
import * as footer from '@/components/design/shell/public-footer.stories'
import { atRest, expectTapArea, isCoarsePointer } from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import { base, text } from '@/components/design/story/post-card-kit'
import { sampleAvatar } from '@/components/design/story/sample-media'
import * as action from '@/components/design/ui/action.stories'
import * as backLink from '@/components/design/ui/back-link.stories'
import * as button from '@/components/design/ui/button.stories'
import * as checkbox from '@/components/design/ui/checkbox.stories'
import * as choice from '@/components/design/ui/choice.stories'
import * as switches from '@/components/design/ui/switch.stories'
import * as tabs from '@/components/design/ui/tabs.stories'
import * as textField from '@/components/design/ui/text-field.stories'
import * as toast from '@/components/design/ui/toast.stories'

const meta = preview.meta({
  title: 'Tests/Tap areas',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  parameters: {
    layout: 'fullscreen',
    // Many components share one page here, so their landmarks repeat.
    a11y: {
      config: {
        rules: [
          { id: 'color-contrast', reviewOnFail: true },
          { id: 'landmark-no-duplicate-banner', enabled: false },
          { id: 'landmark-unique', enabled: false },
        ],
      },
    },
  },
})

/**
 * One control per box, spaced so that no tap area reaches into its neighbor's. The space at the
 * end lets the last one scroll to the middle of the screen.
 */
function Cases({ cases }: { cases: Record<string, ReactNode> }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 48,
        padding: '24px 24px 50vh',
      }}
    >
      {Object.entries(cases).map(([name, control]) => (
        <div data-case={name} key={name}>
          {control}
        </div>
      ))}
    </div>
  )
}

type Find = (box: HTMLElement) => HTMLElement | null | undefined

function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

/** Checks each control's tap area, found inside the box of its case. */
async function expectTapAreas(canvasElement: HTMLElement, controls: [string, Find][]) {
  const missing: string[] = []
  for (const [name, find] of controls) {
    const element = find(caseOf(canvasElement, name))
    await expect(element, name).toBeTruthy()
    element!.scrollIntoView({ block: 'center', inline: 'nearest' })
    await atRest()
    try {
      await expectTapArea(element!)
    } catch {
      missing.push(`${name}: ${element!.outerHTML.slice(0, 80)}`)
    }
  }
  await expect(missing, 'controls with no 44px tap area').toEqual([])
}

type Role = Parameters<ReturnType<typeof within>['getByRole']>[0] & string

function role(kind: Role, name?: string | RegExp): Find {
  return (box) => within(box).getAllByRole(kind, { name })[0]
}

function css(selector: string): Find {
  return (box) => box.querySelector<HTMLElement>(selector)
}

/**
 * Buttons, links and form controls, each in every size that has its own tap area.
 *
 * @summary tap areas of the basic controls
 */
export const Controls = meta.story({
  render: () => (
    <Cases
      cases={{
        primary: <button.Primary.Component />,
        outlined: <button.Primary.Component variant="outlined" />,
        xs: <button.Primary.Component size="xs" />,
        sm: <button.Primary.Component size="sm" />,
        action: <action.OnPost.Component />,
        'action-link': <action.OnPost.Component href="/r/PlantClinic" />,
        'action-icon': (
          <action.OnPost.Component aria-label="More actions" icon="more" label={undefined} />
        ),
        'action-text': (
          <action.OnPost.Component icon={undefined} label="Translate" place="comment" />
        ),
        back: <backLink.ToCommunity.Component />,
        checkbox: <checkbox.Unticked.Component />,
        choice: <choice.NotChosen.Component />,
        switch: <switches.Off.Component />,
        field: <textField.Empty.Component />,
        'bare-field': <textField.NoVisibleLabel.Component />,
        multiline: <textField.SeveralLines.Component />,
        toast: <toast.Success.Component />,
        underline: <tabs.Underline.Component />,
        pill: <tabs.Pill.Component />,
        arrows: <tabs.Many.Component />,
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    await expectTapAreas(canvasElement, [
      ['primary', role('button')],
      ['outlined', role('button')],
      ['xs', role('button')],
      ['sm', role('button')],
      ['action', role('button')],
      ['action-link', role('link')],
      ['action-icon', role('button', 'More actions')],
      ['action-text', role('button', 'Translate')],
      ['back', role('link')],
      ['checkbox', role('checkbox')],
      ['choice', css('label')],
      ['switch', role('switch')],
      ['field', role('textbox')],
      ['bare-field', role('textbox')],
      ['multiline', role('textbox')],
      ['toast', role('button', 'Close notification')],
      ['underline', role('link', 'Comments')],
      ['pill', role('link', 'Comments')],
    ])
    // The arrow shows only on a row that overflows, as this one does on a phone.
    if (window.innerWidth < 768) {
      const more = role('button', 'More tabs')
      await waitFor(() => expect(more(caseOf(canvasElement, 'arrows'))).toBeVisible())
      await expectTapAreas(canvasElement, [['arrows', more]])
    }
  },
})

/**
 * Links and small buttons of the page's chrome, search, communities and feeds. On touch, the
 * sidebar filter and the comment search also use 16px text.
 *
 * @summary tap areas around pages and feeds
 */
export const AroundPages = meta.story({
  name: 'Around pages',
  render: () => (
    <Cases
      cases={{
        breadcrumb: <breadcrumb.ToHome.Component />,
        create: <createLink.Default.Component />,
        footer: <footer.Default.Component />,
        'nav-filter': <navFilter.Empty.Component />,
        'filter-box': <filterBox.Empty.Component />,
        'filter-clear': <filterBox.Empty.Component value="plants" />,
        'search-clear': <commentSearch.WithQuery.Component value="rootbound" />,
        results: <commentResults.Matches.Component />,
        settings: <settings.Default.Component />,
        community: <community.Default.Component />,
        highlights: <highlights.Folded.Component />,
        flair: <sidebar.FlairChips.Component />,
        rules: <postingRules.Default.Component />,
        'user-flair': <userFlair.WithFlair.Component />,
        header: <feedHeader.OtherOwner.Component />,
        recent: <recentPosts.Full.Component />,
        live: <liveUpdate.Default.Component />,
        'avatar-32': <avatar.NoPicture.Component alt="Profile of greg" href="/user/greg" />,
        'avatar-24': (
          <avatar.NoPicture.Component alt="Profile of greg" href="/user/greg" size={24} />
        ),
        summarize: <threadSummary.Start.Component />,
        summary: <threadSummary.Result.Component />,
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    await expectTapAreas(canvasElement, [
      ['breadcrumb', role('link')],
      ['create', role('link')],
      ['footer', role('link', 'About')],
      ['nav-filter', (box) => role('searchbox')(box)?.parentElement],
      ['filter-box', (box) => css('input:not([type="hidden"])')(box)?.parentElement],
      ['filter-clear', role('link', 'Clear filter')],
      ['search-clear', role('link', 'Clear search')],
      ['results', role('link', 'View in thread')],
      ['settings', role('switch')],
      ['community', role('link')],
      ['highlights', css('summary')],
      ['flair', role('link', 'Help')],
      ['rules', (box) => within(box).getByText('Be kind')],
      ['user-flair', role('button', /flair/i)],
      ['header', role('link', /^u\//)],
      ['recent', role('button', 'Clear')],
      ['live', role('link', 'u/fernfan')],
      ['avatar-32', role('link')],
      ['avatar-24', role('link')],
      ['summarize', role('button', 'Summarize')],
      ['summary', role('button', 'Close summary')],
    ])
    // Under 16px, iOS zooms the page when a field takes focus.
    if (isCoarsePointer()) {
      for (const name of ['nav-filter', 'search-clear']) {
        const field = role('searchbox')(caseOf(canvasElement, name))!
        await expect(getComputedStyle(field).fontSize, name).toBe('16px')
      }
    }
  },
})

const AUTHOR = { href: '/user/fernfan', name: 'fernfan', src: sampleAvatar(2) }

function Card({ children }: { children: ReactNode }) {
  return <div className={columns.column}>{children}</div>
}

/**
 * The links and buttons of a post card, and of the pieces a post is written with.
 *
 * @summary tap areas of post cards and the post form
 */
export const Posts = meta.story({
  render: () => (
    <Cases
      cases={{
        author: (
          <Card>
            <PostCard {...base} {...text} author={AUTHOR} community={undefined} />
          </Card>
        ),
        more: (
          <Card>
            <PostCard {...base} {...text} />
          </Card>
        ),
        compact: <compactCard.LinkPost.Component />,
        hidden: <hiddenPost.Default.Component />,
        embed: <embed.Embed.Component />,
        audio: <embed.SpotifyTrack.Component />,
        version: <liveVersion.AboveText.Component />,
        composer: <composer.Files.Component />,
        media: <mediaPicker.Gallery.Component />,
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    await expectTapAreas(canvasElement, [
      ['author', role('link', 'u/fernfan')],
      ['more', role('button', 'More')],
      ['compact', role('link', /comments$/)],
      ['hidden', role('button', 'Undo')],
      ['embed', role('link', /^Play video/)],
      ['audio', role('link', /^Play audio/)],
      ['version', role('link')],
      ['composer', role('tab')],
      ['composer', (box) => within(box).getByText('Add tags')],
      ['media', role('button', /^Move .* down/)],
    ])
  },
})

/**
 * The pickers' buttons, and the link in a picker with no communities.
 *
 * @summary tap areas of the pickers
 */
export const Pickers = meta.story({
  render: () => (
    <Cases
      cases={{
        community: <communityPicker.None.Component />,
        empty: <communityPicker.Nothing.Component id="tap-empty-picker" />,
        flair: <flairPicker.Closed.Component />,
      }}
    />
  ),
  play: async ({ canvasElement, userEvent }) => {
    await expectTapAreas(canvasElement, [
      ['community', role('button', 'Select Community')],
      ['flair', role('button', 'Add flair')],
    ])
    const box = caseOf(canvasElement, 'empty')
    await userEvent.click(box.querySelector('button')!)
    const panel = box.querySelector<HTMLElement>('[popover]')!
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
    await expectTapAreas(canvasElement, [['empty', css('[popover] a')]])
    panel.hidePopover()
  },
})
