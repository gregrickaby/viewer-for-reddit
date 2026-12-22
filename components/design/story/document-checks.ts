import { expect, waitFor } from 'storybook/test'

import { expectScreen } from '@/components/design/story/screen-checks'

/** The same checks as `expectScreen`, on the document inside a `DocumentFrame`. */
export async function expectDocument(canvasElement: HTMLElement) {
  const frame = canvasElement.querySelector('iframe')!
  await waitFor(() => expect(frame.contentDocument?.querySelector('main h1')).toBeTruthy())
  const { body } = frame.contentDocument!
  await expectScreen(body)
  await expect(body.querySelectorAll('main')).toHaveLength(1)
}
