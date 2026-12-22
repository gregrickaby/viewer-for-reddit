import {
  Controls,
  Description,
  DocsStory,
  Stories,
  Subtitle,
  Title,
  useOf,
} from '@storybook/addon-docs/blocks'

/** A story export of a `preview.meta()` file, as far as the docs page reads it. */
interface StoryExport {
  input?: { tags?: string[] }
}

/**
 * Storybook's own docs page, but with the first story in the file as the main example, where
 * Storybook takes the first in the sidebar's order, which is A to Z.
 */
export function DocsPage() {
  const { csfFile } = useOf('meta', ['meta'])
  const exports = csfFile.moduleExports
  const shown = ((exports.__namedExportsOrder ?? []) as string[])
    .map((name) => exports[name] as StoryExport | undefined)
    .filter((story) => story?.input && !story.input.tags?.includes('!autodocs'))
  const main = shown[0]
  const single = shown.length === 1

  return (
    <>
      <Title />
      <Subtitle />
      <Description of="meta" />
      {main && single ? <Description of={main} /> : null}
      {main ? <DocsStory __primary expanded={false} of={main} withToolbar /> : null}
      {main ? <Controls of={main} /> : null}
      {single ? null : <Stories />}
    </>
  )
}
