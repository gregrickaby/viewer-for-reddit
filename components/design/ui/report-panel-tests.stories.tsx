import type { ReactNode } from 'react'
import { useState } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { menuIn, openMenu } from '@/components/design/story/menu-play'
import { clickAt, pressKey } from '@/components/design/story/play'
import { partsOf } from '@/components/design/story/report-play'
import { COMMUNITY_RULES, MANY_RULES, SITE_RULES } from '@/components/design/story/report-samples'
import { ReportStage } from '@/components/design/story/report-stage'
import { ReportPanel, type ReportPanelFormProps } from '@/components/design/ui/report-panel'

const meta = preview.meta({
  title: 'Tests/Report panel',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  component: ReportPanel as (props: ReportPanelFormProps) => ReactNode,
  parameters: { layout: 'fullscreen' },
  args: {
    action: '/report',
    communityName: 'r/PugLife',
    communityRules: COMMUNITY_RULES,
    id: 'report-test',
    siteRules: SITE_RULES,
  },
  render: (args) => (
    <ReportStage id={args.id}>
      <ReportPanel {...args} />
    </ReportStage>
  ),
})

function closed(panel: HTMLElement) {
  return waitFor(() => expect(panel.matches(':popover-open')).toBe(false))
}

/**
 * The browser's own required check stops a send with nothing picked, and lets one through after a
 * pick. Choosing a reason takes the whole row, label included.
 *
 * @summary Report needs a reason, by the browser's check
 */
export const NeedsAReason = meta.story({
  name: 'Needs a reason',
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { panel } = await openMenu(canvasElement)
    const { form, radios } = partsOf(panel)
    await expect(form!.checkValidity()).toBe(false)
    await expect(radios[0]!.validity.valueMissing).toBe(true)
    await userEvent.click(canvas.getByText('Ask a vet, not the internet'))
    await expect(canvas.getByRole('radio', { name: 'Ask a vet, not the internet' })).toBeChecked()
    await expect(form!.checkValidity()).toBe(true)
    // One group across both lists: picking one of Reddit's clears the community's.
    await userEvent.click(canvas.getByText('Spam'))
    await expect(radios.filter((radio) => radio.checked)).toHaveLength(1)
    await expect(new FormData(form!).get('reason')).toBe('site:Spam')
  },
})

/**
 * Closes on Cancel and on the close button wherever it runs. In the Vitest browser it also opens
 * from the keyboard and closes on Escape, with focus back on the button, and closes on a real tap
 * outside. In the Storybook UI, which can't press real keys or click a point, those three steps
 * are skipped and the panel is closed by script instead.
 *
 * @summary opens and closes with no script
 */
export const OpensAndCloses = meta.story({
  name: 'Opens and closes',
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await expect(panel.matches(':popover-open')).toBe(false)
    await openMenu(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }))
    await closed(panel)

    trigger.focus()
    if (await pressKey('Enter')) {
      await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
      await expect(panel.contains(document.activeElement)).toBe(true)
      await pressKey('Escape')
      await closed(panel)
      await waitFor(() => expect(document.activeElement).toBe(trigger))
    }

    await openMenu(canvasElement)
    panel.querySelector<HTMLElement>('button[aria-label="Close"]')!.click()
    await closed(panel)

    await openMenu(canvasElement)
    // The page's corner is on the scrim, outside the sheet, at every width, left of any scrollbar
    // gutter: a click past the page's own box is refused. A real tap needs the Vitest browser;
    // elsewhere this step is skipped and the panel is closed by script.
    if (await clickAt(panel.getBoundingClientRect().width - 4, 4)) await closed(panel)
    else panel.hidePopover()
  },
})

/**
 * While sending, the picked radio keeps focus and nothing else can be picked. Enter on it, Report
 * and the arrow keys do nothing, so the form never submits again, and focus stays where it was.
 *
 * @summary no second send and no lost focus while sending
 */
export const SendingKeepsFocus = meta.story({
  name: 'Sending keeps focus',
  args: { chosen: 'rule:Be kind', state: 'sending' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { panel } = await openMenu(canvasElement)
    const { form, radios } = partsOf(panel)
    let submits = 0
    form!.addEventListener('submit', (event) => {
      event.preventDefault()
      submits++
    })
    const picked = canvas.getByRole('radio', { name: 'Be kind to each other' })
    picked.focus()
    await expect(picked).toHaveFocus()
    await pressKey('Enter')
    await pressKey('ArrowDown')
    await pressKey('Space')
    await expect(submits).toBe(0)
    await expect(picked).toHaveFocus()
    await expect(picked).toBeChecked()
    await expect(radios.filter((radio) => !radio.matches(':disabled'))).toEqual([picked])

    const report = canvas.getByRole('button', { name: 'Report' })
    report.focus()
    await expect(report).toHaveFocus()
    report.click()
    await pressKey('Enter')
    await pressKey('Space')
    await expect(submits).toBe(0)
    await expect(report).toHaveFocus()
    await expect(getComputedStyle(report).pointerEvents).toBe('none')
    await userEvent.click(canvas.getByRole('button', { name: 'Cancel' }))
    await closed(panel)
  },
})

/**
 * A report as a page would wire it: a function action that marks the panel as sending, waits and
 * then marks it sent. The wrapper counts every call.
 */
const sends = fn()

function Stateful(props: ReportPanelFormProps) {
  const [state, setState] = useState<'choosing' | 'sending' | 'sent'>('choosing')
  const [chosen, setChosen] = useState<string | undefined>()
  return (
    <ReportStage id={props.id}>
      <ReportPanel
        {...props}
        action={async (data) => {
          const reason = String(data.get('reason'))
          sends(reason)
          setChosen(reason)
          setState('sending')
          await new Promise((resolve) => setTimeout(resolve, 400))
          setState('sent')
        }}
        chosen={chosen}
        state={state}
      />
    </ReportStage>
  )
}

const statefulMeta = {
  render: (args: ReportPanelFormProps) => <Stateful {...args} />,
}

/**
 * Report pressed twice in a row, as fast as a double tap: the action runs once.
 *
 * @summary a double press on Report sends one report
 */
export const PressedTwice = meta.story({
  ...statefulMeta,
  name: 'Pressed twice',
  play: async ({ canvas, canvasElement, userEvent }) => {
    sends.mockClear()
    const { panel } = await openMenu(canvasElement)
    await userEvent.click(canvas.getByText('Be kind to each other'))
    const report = canvas.getByRole('button', { name: 'Report' })
    report.click()
    report.click()
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent(/Thanks/))
    await expect(sends).toHaveBeenCalledTimes(1)
    panel.hidePopover()
  },
})

/**
 * Enter on the picked radio twice in a row: the action runs once.
 *
 * @summary a double Enter on a radio sends one report
 */
export const EnterTwice = meta.story({
  ...statefulMeta,
  name: 'Enter twice',
  play: async ({ canvas, canvasElement, userEvent }) => {
    sends.mockClear()
    const { panel } = await openMenu(canvasElement)
    await userEvent.click(canvas.getByText('Be kind to each other'))
    const picked = canvas.getByRole('radio', { name: 'Be kind to each other' })
    picked.focus()
    if (!(await pressKey('Enter'))) {
      panel.hidePopover()
      return
    }
    await pressKey('Enter')
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent(/Thanks/))
    await expect(sends).toHaveBeenCalledTimes(1)
    panel.hidePopover()
  },
})

/**
 * A caller that fails and never shows a sending state: the panel goes from failed to failed, so
 * only the end of the action can release the guard.
 */
function AlwaysFails(props: ReportPanelFormProps) {
  const [failures, setFailures] = useState(0)
  return (
    <ReportStage id={props.id}>
      <ReportPanel
        {...props}
        action={async () => {
          sends()
          await new Promise((resolve) => setTimeout(resolve, 100))
          setFailures((count) => count + 1)
        }}
        chosen="rule:Be kind"
        error={`Failed ${failures} times`}
        state={failures ? 'failed' : 'choosing'}
      />
    </ReportStage>
  )
}

/**
 * A failed send can be tried again, and again: Report pressed after each failure runs the action
 * each time, even when the panel never shows a sending state in between.
 *
 * @summary Report works again after a failure
 */
export const RetryAfterFailure = meta.story({
  render: (args: ReportPanelFormProps) => <AlwaysFails {...args} />,
  name: 'Retry after failure',
  play: async ({ canvas, canvasElement }) => {
    sends.mockClear()
    const { panel } = await openMenu(canvasElement)
    const report = () => canvas.getByRole('button', { name: 'Report' })
    report().click()
    await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('Failed 1 times'))
    // The message shows a moment before the action settles, so a press may land while it still
    // runs and is refused; pressing until the action runs again shows the guard let go.
    await waitFor(() => {
      report().click()
      expect(sends).toHaveBeenCalledTimes(2)
    })
    await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('Failed 2 times'))
    await waitFor(() => {
      report().click()
      expect(sends).toHaveBeenCalledTimes(3)
    })
    await waitFor(() => expect(canvas.getByRole('alert')).toHaveTextContent('Failed 3 times'))
    await expect(sends).toHaveBeenCalledTimes(3)
    panel.hidePopover()
  },
})

/**
 * A choosing form submits the reason and the hidden fields it was given.
 *
 * @summary the form sends the reason
 */
export const SendsTheReason = meta.story({
  name: 'Sends the reason',
  args: { chosen: 'rule:No selling', fields: <input name="id" type="hidden" value="t3_abc123" /> },
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const { form } = partsOf(panel)
    const data = new FormData(form!)
    await expect(data.get('reason')).toBe('rule:No selling')
    await expect(data.get('id')).toBe('t3_abc123')
    await expect(form!.checkValidity()).toBe(true)
    await expect(form!.method).toBe('post')
    panel.hidePopover()
  },
})

/**
 * Sixteen rules, one of them long: nothing runs past the sides of the sheet, the long name wraps,
 * the list scrolls to its last reason under the title, and the buttons stay inside the sheet and
 * on screen the whole time. The phone runs this at its own width; the 320px width and a phone
 * turned sideways are the same rules at less room.
 *
 * @summary many long rules: the list scrolls, the buttons stay
 */
export const ManyLongRules = meta.story({
  name: 'Many long rules',
  args: { communityRules: MANY_RULES },
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const { footer, scroll, sheet } = partsOf(panel)
    try {
      const sheetBox = sheet.getBoundingClientRect()
      await expect(scroll!.scrollWidth).toBeLessThanOrEqual(scroll!.clientWidth)
      for (const label of panel.querySelectorAll('label')) {
        await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
      }
      const buttons = [...footer!.querySelectorAll('button')]
      for (const button of buttons) {
        const box = button.getBoundingClientRect()
        await expect(box.left).toBeGreaterThanOrEqual(sheetBox.left)
        await expect(box.right).toBeLessThanOrEqual(sheetBox.right)
        await expect(box.bottom).toBeLessThanOrEqual(window.innerHeight)
      }
      const last = [...panel.querySelectorAll('label')].at(-1)!
      scroll!.scrollTop = scroll!.scrollHeight
      await expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        scroll!.getBoundingClientRect().bottom + 1,
      )
      await expect(last.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        scroll!.getBoundingClientRect().top,
      )
    } finally {
      panel.hidePopover()
    }
  },
})

/**
 * Where the page scrolls, an open report panel holds it still at every width, and the
 * scrollbar's gutter stays reserved. The Options menu from 768px doesn't lock the page: see
 * Tests/Menu.
 *
 * @summary the page doesn't scroll behind the report panel
 */
export const LocksThePage = meta.story({
  name: 'Locks the page',
  render: (args) => (
    <>
      <ReportStage id={args.id}>
        <ReportPanel {...args} />
      </ReportStage>
      <div style={{ height: '300vh' }} />
    </>
  ),
  play: async ({ canvasElement }) => {
    const root = document.documentElement
    await expect(root.scrollHeight).toBeGreaterThan(root.clientHeight)
    await expect(getComputedStyle(root).overflow).not.toBe('hidden')
    const { panel } = await openMenu(canvasElement)
    await expect(getComputedStyle(root).overflow).toBe('hidden')
    await expect(getComputedStyle(root).scrollbarGutter).toContain('stable')
    panel.hidePopover()
    await waitFor(() => expect(getComputedStyle(root).overflow).not.toBe('hidden'))
  },
})

/**
 * The question, each group heading, each radio, and the failed message start at the same edge as
 * the title: 32px in from the sheet, at phone and desktop sizes.
 *
 * @summary the form lines up with the title
 */
export const LinesUp = meta.story({
  name: 'Lines up',
  args: { chosen: 'site:Spam', state: 'failed' },
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const { sheet } = partsOf(panel)
    const textLeft = (element: Element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getBoundingClientRect().left
    }
    const title = textLeft(panel.querySelector('[id$="-title"]')!)
    await expect(title - sheet.getBoundingClientRect().left).toBeCloseTo(32, 0)
    const rows = [
      textLeft(canvas.getByText('Why are you reporting this post?')),
      textLeft(canvas.getByText('r/PugLife rules')),
      textLeft(canvas.getByText('Reddit rules')),
      canvas.getByRole('radio', { name: 'Spam' }).getBoundingClientRect().left,
      textLeft(canvas.getByRole('alert')),
    ]
    for (const left of rows) await expect(Math.abs(left - title)).toBeLessThanOrEqual(1)
    panel.hidePopover()
  },
})

/**
 * The thank-you line starts at the title's edge too.
 *
 * @summary the sent line lines up with the title
 */
export const LinesUpSent = meta.story({
  name: 'Lines up, sent',
  args: { state: 'sent' },
  play: async ({ canvas, canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const left = (element: Element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getBoundingClientRect().left
    }
    await expect(
      Math.abs(left(canvas.getByRole('status')) - left(panel.querySelector('[id$="-title"]')!)),
    ).toBeLessThanOrEqual(1)
    panel.hidePopover()
  },
})
