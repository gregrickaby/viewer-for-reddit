import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, expectApprovedLook, atRest } from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import {
  CommunityPreview,
  HoverCardBox,
  PersonPreview,
  PreviewNotice,
  PreviewSkeleton,
  SuspendedPreview,
} from '@/components/design/ui/hover-card'

/** Opens the box under a link, as the island's popover is, and waits for it to show. */
async function open(canvasElement: HTMLElement) {
  const box = canvasElement.querySelector<HTMLElement>('[popover="hint"]')!
  const link = canvasElement.querySelector<HTMLElement>('a')!
  if (!box.matches(':popover-open')) {
    ;(box.showPopover as (options: { source: HTMLElement }) => void).call(box, { source: link })
  }
  await atRest(box)
  await waitFor(() => expect(getComputedStyle(box).opacity).toBe('1'))
  await expect(box).toHaveAttribute('role', 'tooltip')
  await expect(boxOf(box).width).toBeLessThanOrEqual(320)
  await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
  for (const picture of box.querySelectorAll('img')) {
    await waitFor(() => expect(picture.complete && picture.naturalWidth > 0).toBe(true))
  }
  return box
}

const meta = preview.meta({
  title: 'Molecules/Hover card',
  component: HoverCardBox,
  args: { id: 'hover-card-story', children: null },
  render: (args) => (
    <div style={{ minHeight: 320 }}>
      <a href="#card">r/exampleplants</a>
      <HoverCardBox {...args} />
    </div>
  ),
})

/** Opens the card and checks it says `text`, comparing its look as `look`. */
function shows(text: string, look?: string) {
  return async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const box = await open(canvasElement)
    await expect(box).toHaveTextContent(text)
    if (look) {
      await expectApprovedLook(canvasElement, look, { element: box, forcedStates: false })
    }
  }
}

/**
 * A community: picture, name, member count, then its title and description.
 *
 * @summary a community's card
 */
export const Community = meta.story({
  args: {
    children: (
      <CommunityPreview
        description="A place to share what you grow, indoors or out, and to ask for help."
        icon={sampleAvatar(1)}
        members={1_200_000}
        name="exampleplants"
        title="Plants at home"
      />
    ),
  },
  play: shows('1.2M members', 'hover-card-community'),
})

/**
 * No picture gets the round "r/" icon, and the description stops after four lines.
 *
 * @summary no picture and long text
 */
export const LongText = meta.story({
  name: 'No picture, long text',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    children: (
      <CommunityPreview
        description={'This description goes on for a while, and then some more. '.repeat(8)}
        icon={null}
        members={438_000}
        name="averylongexamplename1"
        title="A community with a title long enough that it needs a second line to fit"
      />
    ),
  },
  play: shows('438K members'),
})

/**
 * An NSFW community under the blur setting: the picture is blurred inside its circle.
 *
 * @summary a blurred NSFW community
 */
export const Nsfw = meta.story({
  name: 'NSFW, blurred',
  args: {
    children: (
      <CommunityPreview
        blurred
        description="Members must be 18 or older."
        icon={sampleAvatar(2)}
        members={86_000}
        name="exampleadult"
        nsfw
        title="For adults only"
      />
    ),
  },
  play: async ({ canvasElement }) => {
    const box = await open(canvasElement)
    await expect(box).toHaveTextContent('NSFW')
    await expect(getComputedStyle(box.querySelector('img')!).filter).toBe('blur(8px)')
  },
})

/**
 * A person: picture or the person icon, karma and when they joined.
 *
 * @summary a person's card
 */
export const Person = meta.story({
  args: {
    children: (
      <PersonPreview icon={null} joined="Joined 3mo ago" karma="950 karma" name="example_two" />
    ),
  },
  play: shows('950 karma', 'hover-card-person'),
})

/** @summary a suspended account */
export const Suspended = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { children: <SuspendedPreview name="example_three" /> },
  play: shows('This account has been suspended by Reddit.'),
})

/** @summary only a reason: failed, refused or paused */
export const Notice = meta.story({
  name: 'Private',
  args: { children: <PreviewNotice message="r/examplequiet is private." /> },
  play: shows('r/examplequiet is private.'),
})

/** @summary the card while it loads */
export const Loading = meta.story({
  args: { children: <PreviewSkeleton /> },
  play: async ({ canvasElement }) => {
    const box = await open(canvasElement)
    await expect(box.querySelector('[aria-busy="true"]')).toBeVisible()
  },
})
