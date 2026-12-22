/* oxlint-disable nextjs/no-img-element -- the stories write the plain markup Reddit's text carries */
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentThread } from '@/components/design/comments/comment-thread'
import { commentWith, deepChain, inDeepColumn } from '@/components/design/story/comment-sample'
import {
  everythingText,
  InlinePicture,
  wideShot,
} from '@/components/design/story/formatted-text-sample'
import {
  byTheme,
  boxOf,
  clickAt,
  expectApprovedLook,
  interact,
  pressKey,
  withMoves,
  atRest,
} from '@/components/design/story/play'
import { isWide } from '@/components/design/story/post-card-kit'
import { sampleImage, sampleVideo } from '@/components/design/story/sample-media'
import { FormattedText, Spoiler, TableScroll } from '@/components/design/ui/formatted-text'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Formatted text',
  component: FormattedText,
})

/**
 * Two paragraphs of body text with the inline styles: bold, italic, strikethrough,
 * superscript, subscript and a link.
 *
 * @summary paragraphs and inline styles
 */
export const Paragraphs = meta.story({
  args: {
    children: (
      <>
        <p>
          The coffee shop on the corner opens at <strong>seven</strong> every morning, and the line
          reaches the <em>sidewalk</em> by eight. The owner says the first batch is <del>never</del>{' '}
          ready before then, and the <s>old sign</s> is gone.
        </p>
        <p>
          Regulars order the same drink<sup>1</sup> with oat milk<sub>2</sub>, and they share the
          recipe on <a href="https://example.com">their community page</a>.
        </p>
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.firstElementChild as HTMLElement
    const rootStyle = getComputedStyle(root)
    await expect(rootStyle.fontSize).toBe('14px')
    await expect(rootStyle.lineHeight).toBe('20px')
    await expect(rootStyle.color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))

    const paragraphs = [...canvasElement.querySelectorAll<HTMLElement>('p')]
    await expect(paragraphs).toHaveLength(2)
    await expect(getComputedStyle(paragraphs[0]!).marginTop).toBe('0px')
    await expect(getComputedStyle(paragraphs[0]!).marginBottom).toBe('16px')
    await expect(getComputedStyle(paragraphs[1]!).marginTop).toBe('14px')
    await expect(getComputedStyle(paragraphs[1]!).marginBottom).toBe('0px')

    const strong = canvasElement.querySelector('strong')!
    await expect(getComputedStyle(strong).fontWeight).toBe('700')
    const em = canvasElement.querySelector('em')!
    await expect(getComputedStyle(em).fontStyle).toBe('italic')

    for (const struck of canvasElement.querySelectorAll<HTMLElement>('del, s')) {
      const struckStyle = getComputedStyle(struck)
      await expect(struckStyle.textDecorationLine).toBe('line-through')
      await expect(struckStyle.textDecorationColor).toBe(rootStyle.color)
    }

    const sup = canvasElement.querySelector('sup')!
    const supStyle = getComputedStyle(sup)
    await expect(parseFloat(supStyle.fontSize)).toBeLessThan(14)
    await expect(supStyle.lineHeight).toBe('20px')
    const sub = canvasElement.querySelector('sub')!
    const subStyle = getComputedStyle(sub)
    await expect(parseFloat(subStyle.fontSize)).toBeLessThan(14)
    await expect(subStyle.lineHeight).toBe('20px')

    const link = canvas.getByRole('link', { name: 'their community page' })
    const linkStyle = getComputedStyle(link)
    await expect(linkStyle.color).toBe(byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'))
    await expect(linkStyle.textDecorationLine).toBe('underline')
    await expectApprovedLook(canvasElement, 'formatted-text-paragraphs', { forcedStates: false })
  },
})

/**
 * All six heading levels, each with a paragraph below it. Every level shares the body font and
 * color, and has its own size, line height and weight below and from 768px.
 *
 * @summary six heading levels
 */
export const Headings = meta.story({
  args: {
    children: (
      <>
        <h1>Morning at the corner bakery</h1>
        <p>The ovens warm up before the streetlights turn off.</p>
        <h2>Bread on the first rack</h2>
        <p>Sourdough loaves come out with dark, crackling crusts.</p>
        <h3>Pastries beside the counter</h3>
        <p>Almond croissants sell out most Saturdays by nine.</p>
        <h4>Orders for the weekend</h4>
        <p>Call ahead for a loaf and the shop sets it aside.</p>
        <h5>Allergens and ingredients</h5>
        <p>The card by the register lists flour, butter and nuts.</p>
        <h6>Parking on the side street</h6>
        <p>Meters run from eight until six, except on Sundays.</p>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.firstElementChild as HTMLElement
    const rootStyle = getComputedStyle(root)
    const wide = matchMedia('(width >= 768px)').matches
    // font size, line height and weight of h1 to h6
    const expected = wide
      ? [
          ['20px', '20px', '400'],
          ['20px', '20px', '400'],
          ['18px', '24px', '400'],
          ['16px', '20px', '600'],
          ['14px', '20px', '600'],
          ['14px', '20px', '400'],
        ]
      : [
          ['24px', '28px', '400'],
          ['18px', '24px', '400'],
          ['16px', '20px', '400'],
          ['14px', '20px', '600'],
          ['14px', '20px', '600'],
          ['14px', '20px', '400'],
        ]
    const headings = [...canvasElement.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')]
    await expect(headings).toHaveLength(6)
    for (const [index, heading] of headings.entries()) {
      const style = getComputedStyle(heading)
      const [size, line, weight] = expected[index]!
      await expect(style.fontFamily).toBe(rootStyle.fontFamily)
      await expect(style.color).toBe(rootStyle.color)
      await expect(style.fontSize).toBe(size)
      await expect(style.lineHeight).toBe(line)
      await expect(style.fontWeight).toBe(weight)
      const fontSize = parseFloat(style.fontSize)
      await expect(style.marginTop).toBe(index === 0 ? '0px' : `${fontSize}px`)
      await expect(style.marginBottom).toBe(`${fontSize / 2}px`)
    }

    const paragraphs = [...canvasElement.querySelectorAll<HTMLElement>('p')]
    for (const paragraph of paragraphs) {
      await expect(getComputedStyle(paragraph).marginTop).toBe('14px')
    }
    await expectApprovedLook(canvasElement, 'formatted-text-headings', { forcedStates: false })
  },
})

/**
 * A bulleted list and a numbered list, each nested three deep, a nested list followed by text,
 * and one item that holds two paragraphs.
 *
 * @summary bulleted and numbered lists
 */
export const Lists = meta.story({
  args: {
    children: (
      <>
        <ul>
          <li>Bring a reusable cup for the morning coffee run.</li>
          <li>
            Pick up a few things from the market:
            <ul>
              <li>
                Produce
                <ul>
                  <li>Apples and pears from the orchard stand</li>
                </ul>
              </li>
              <li>Bread from the corner bakery</li>
            </ul>
          </li>
          <li>
            Check the list once more:
            <ul>
              <li>Milk and eggs</li>
            </ul>
            then head home.
          </li>
          <li>
            <p>Leave the bag by the door when you get home.</p>
            <p>Wash the cup before it dries.</p>
          </li>
        </ul>
        <ol>
          <li>Rinse the beans and let them soak overnight.</li>
          <li>
            In the morning, drain them and:
            <ol>
              <li>
                Simmer gently
                <ol>
                  <li>Skim the foam as it rises</li>
                </ol>
              </li>
              <li>Season with a pinch of salt</li>
            </ol>
          </li>
        </ol>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const topList = canvasElement.querySelector<HTMLElement>('ul')!
    await expect(getComputedStyle(topList).paddingLeft).toBe('32px')
    await expect(getComputedStyle(topList).marginBottom).toBe('16px')

    const ordered = canvasElement.querySelector<HTMLElement>('ol')!
    await expect(getComputedStyle(ordered).paddingLeft).toBe('32px')

    for (const list of canvasElement.querySelectorAll<HTMLElement>('ul')) {
      await expect(getComputedStyle(list).listStyleType).toBe('disc')
    }
    for (const list of canvasElement.querySelectorAll<HTMLElement>('ol')) {
      await expect(getComputedStyle(list).listStyleType).toBe('decimal')
    }

    for (const item of canvasElement.querySelectorAll<HTMLElement>('li')) {
      await expect(getComputedStyle(item).marginTop).toBe('4px')
    }

    for (const nested of canvasElement.querySelectorAll<HTMLElement>(
      'ul ul, ul ol, ol ul, ol ol',
    )) {
      const style = getComputedStyle(nested)
      await expect(style.marginTop).toBe('0px')
      await expect(style.marginBottom).toBe('0px')
    }

    const itemParagraphs = [...canvasElement.querySelectorAll<HTMLElement>('li > p')]
    await expect(itemParagraphs).toHaveLength(2)
    for (const paragraph of itemParagraphs) {
      await expect(getComputedStyle(paragraph).marginTop).toBe('0px')
      await expect(getComputedStyle(paragraph).marginBottom).toBe('0px')
    }
    await expect(itemParagraphs[1]!.getBoundingClientRect().top).toBeCloseTo(
      itemParagraphs[0]!.getBoundingClientRect().bottom,
      1,
    )

    const checkList = [...canvasElement.querySelectorAll<HTMLElement>('li')].find((item) =>
      item.textContent?.includes('Check the list once more'),
    )!
    const checkNested = checkList.querySelector<HTMLElement>('ul')!
    const trailing = checkNested.nextSibling!
    await expect(trailing.nodeType).toBe(Node.TEXT_NODE)
    const trailingRange = document.createRange()
    trailingRange.selectNodeContents(trailing)
    // The text's own box sits a pixel or two inside its 20px line, so only a margin would open a gap.
    await expect(
      trailingRange.getBoundingClientRect().top - checkNested.getBoundingClientRect().bottom,
    ).toBeLessThan(4)
    await expectApprovedLook(canvasElement, 'formatted-text-lists', { forcedStates: false })
  },
})

/**
 * A quote with two paragraphs and a second quote nested three deep, with the quote bar, padding
 * and margins.
 *
 * @summary quotes with nested quotes
 */
export const Quotes = meta.story({
  args: {
    children: (
      <>
        <blockquote>
          <p>The first frost arrived before dawn and left a pale coat on the garden fence.</p>
          <p>By noon the porch was warm enough to sit on again with a cup of tea.</p>
        </blockquote>
        <blockquote>
          <p>Level one of the nested quote.</p>
          <blockquote>
            <p>Level two of the nested quote.</p>
            <blockquote>
              <p>Level three ends here.</p>
            </blockquote>
          </blockquote>
        </blockquote>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const quotes = [...canvasElement.querySelectorAll<HTMLElement>('blockquote')]
    await expect(quotes).toHaveLength(4)

    const first = quotes[0]!
    const firstStyle = getComputedStyle(first)
    await expect(firstStyle.borderLeftWidth).toBe('5px')
    await expect(firstStyle.borderLeftStyle).toBe('solid')
    await expect(firstStyle.borderLeftColor).toBe(byTheme('rgb(242, 242, 242)', 'rgb(30, 30, 30)'))
    await expect(firstStyle.paddingTop).toBe('8px')
    await expect(firstStyle.paddingBottom).toBe('8px')
    await expect(firstStyle.paddingLeft).toBe('16px')
    await expect(firstStyle.paddingRight).toBe('16px')
    await expect(firstStyle.marginTop).toBe('0px')
    await expect(firstStyle.marginBottom).toBe('16px')
    await expect(firstStyle.marginLeft).toBe('8px')
    await expect(firstStyle.marginRight).toBe('0px')
    await expect(firstStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)')

    const lastParagraph = first.querySelector('p:last-child')!
    await expect(getComputedStyle(lastParagraph).marginBottom).toBe('0px')

    const second = quotes[1]!
    const secondStyle = getComputedStyle(second)
    await expect(secondStyle.marginTop).toBe('8px')
    await expect(secondStyle.marginBottom).toBe('0px')

    const deepest = quotes[3]!
    const deepestStyle = getComputedStyle(deepest)
    await expect(deepestStyle.borderLeftWidth).toBe('5px')
    await expect(deepestStyle.borderLeftColor).toBe(
      byTheme('rgb(242, 242, 242)', 'rgb(30, 30, 30)'),
    )
    await expect(deepestStyle.paddingBottom).toBe('0px')
    await expectApprovedLook(canvasElement, 'formatted-text-quotes', { forcedStates: false })
  },
})

/**
 * Two paragraphs with a horizontal rule between them.
 *
 * @summary a horizontal rule
 */
export const Rule = meta.story({
  tags: HIDDEN,
  args: {
    children: (
      <>
        <p>The shop posted a short notice on the door about the holiday hours.</p>
        <hr />
        <p>Regular hours return on the second Monday of January.</p>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const rule = canvasElement.querySelector('hr')!
    const style = getComputedStyle(rule)
    await expect(style.marginTop).toBe('0px')
    await expect(style.marginBottom).toBe('0px')
    await expect(style.borderTopWidth).toBe('0px')
    await expect(style.borderBottomWidth).toBe('1px')
    await expect(style.borderBottomStyle).toBe('solid')
    await expect(style.borderBottomColor).toBe(
      byTheme('rgba(0, 0, 0, 0.2)', 'rgba(255, 255, 255, 0.2)'),
    )
    await expect(style.borderLeftWidth).toBe('0px')
    await expectApprovedLook(canvasElement, 'formatted-text-rule', { forcedStates: false })
  },
})

/**
 * Text that sits directly in the component beside a paragraph and a quote, with no paragraph
 * around it.
 *
 * @summary loose text beside blocks
 */
export const LooseText = meta.story({
  tags: HIDDEN,
  args: {
    children: (
      <>
        <p>The market opens at six.</p>
        Vendors set up their stalls while the street is still quiet.
        <blockquote>
          <p>Arrive early for the best tomatoes.</p>
        </blockquote>
        By nine the aisles are crowded.
        <p>Most stalls take cards now.</p>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.firstElementChild as HTMLElement
    await expect(root.textContent).toContain('Vendors set up their stalls')
    await expect(root.textContent).toContain('By nine the aisles are crowded.')

    const quote = canvasElement.querySelector<HTMLElement>('blockquote')!
    const quoteStyle = getComputedStyle(quote)
    await expect(quoteStyle.marginTop).toBe('8px')
    await expect(quoteStyle.marginBottom).toBe('16px')
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)

    const paragraphs = [...canvasElement.querySelectorAll<HTMLElement>(':scope > div > p')]
    await expect(getComputedStyle(paragraphs[0]!).marginTop).toBe('0px')
    await expect(getComputedStyle(paragraphs[1]!).marginTop).toBe('14px')
    await expect(getComputedStyle(paragraphs[1]!).marginBottom).toBe('0px')
    await expectApprovedLook(canvasElement, 'formatted-text-loose-text', { forcedStates: false })
  },
})

/**
 * Lists and quotes three deep, a long unbroken word and a long URL, all inside a 320px wrapper.
 * Nothing pushes the wrapper or the text wider than the column.
 *
 * @summary formatted text in a 320px column
 */
export const NarrowPhone = meta.story({
  tags: HIDDEN,
  render: () => (
    <div style={{ width: 320 }}>
      <FormattedText>
        <p>
          A long word such as pneumonoultramicroscopicsilicovolcanoconiosis should wrap without
          pushing the column wider.
        </p>
        <ul>
          <li>
            First level
            <ul>
              <li>
                Second level
                <ul>
                  <li>Third level with a long label that still has to fit inside the column.</li>
                </ul>
              </li>
            </ul>
          </li>
        </ul>
        <blockquote>
          <p>First level quote</p>
          <blockquote>
            <p>Second level quote</p>
            <blockquote>
              <p>Third level quote with another pneumonoultramicroscopicsilicovolcanoconiosis.</p>
            </blockquote>
          </blockquote>
        </blockquote>
        <p>
          <a href="https://example.com/articles/a-very-long-address-without-any-spaces-to-break">
            https://example.com/articles/a-very-long-address-without-any-spaces-to-break
          </a>
        </p>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const wrapper = canvasElement.firstElementChild as HTMLElement
    const root = wrapper.firstElementChild as HTMLElement
    await expect(wrapper.scrollWidth).toBeLessThanOrEqual(wrapper.clientWidth)
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
    await expectApprovedLook(canvasElement, 'formatted-text-narrow-phone', { forcedStates: false })
  },
})

/**
 * The same content one plain div inside the component, so every tag style and the first and last
 * margin rules still apply.
 *
 * @summary formatted text inside another div
 */
export const InsideAnotherElement = meta.story({
  tags: HIDDEN,
  args: {
    children: (
      <div>
        <p>The first paragraph sits flush at the top of the text.</p>
        <ul>
          <li>
            A top-level item
            <ul>
              <li>A nested item under it</li>
            </ul>
          </li>
        </ul>
        <blockquote>
          <p>A quote keeps its bar and padding inside the extra wrapper.</p>
        </blockquote>
        <p>
          The last paragraph has a <a href="https://example.com">link</a> and sits flush at the
          bottom.
        </p>
      </div>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.firstElementChild as HTMLElement
    const wrapper = root.firstElementChild as HTMLElement
    await expect(wrapper.tagName).toBe('DIV')

    const first = wrapper.firstElementChild as HTMLElement
    await expect(getComputedStyle(first).marginTop).toBe('0px')
    const last = wrapper.lastElementChild as HTMLElement
    await expect(getComputedStyle(last).marginBottom).toBe('0px')

    const list = wrapper.querySelector<HTMLElement>('ul')!
    await expect(getComputedStyle(list).paddingLeft).toBe('32px')
    const nested = wrapper.querySelector<HTMLElement>('ul ul')!
    await expect(getComputedStyle(nested).marginTop).toBe('0px')
    await expect(getComputedStyle(nested).marginBottom).toBe('0px')

    const quote = wrapper.querySelector<HTMLElement>('blockquote')!
    const quoteStyle = getComputedStyle(quote)
    await expect(quoteStyle.borderLeftWidth).toBe('5px')
    await expect(quoteStyle.borderLeftColor).toBe(byTheme('rgb(242, 242, 242)', 'rgb(30, 30, 30)'))
    await expect(quoteStyle.paddingLeft).toBe('16px')

    const link = canvas.getByRole('link', { name: 'link' })
    const linkStyle = getComputedStyle(link)
    await expect(linkStyle.color).toBe(byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'))
    await expect(linkStyle.textDecorationLine).toBe('underline')
    await expectApprovedLook(canvasElement, 'formatted-text-inside-another-element', {
      forcedStates: false,
    })
  },
})

function mono(family: string) {
  return family.includes('Noto Mono') && family.includes('monospace')
}

/**
 * Short inline code in a sentence, inside bold text, a link and a list item, and one long piece
 * of code that wraps onto several lines.
 *
 * @summary inline code
 */
export const InlineCode = meta.story({
  args: {
    children: (
      <>
        <p>
          Run <code>npm install</code> before the first build, then start the server.
        </p>
        <p>
          <strong>
            Set <code>NODE_ENV</code> first
          </strong>{' '}
          or read the{' '}
          <a href="https://example.com">
            notes on <code>config.json</code>
          </a>
          .
        </p>
        <ul>
          <li>
            Save the file as <code>settings.local.json</code> in the project folder.
          </li>
        </ul>
        <p>
          The long form is{' '}
          <code>
            curl --silent --show-error --location --header {'"Accept: application/json"'} --output
            response.json https://example.com/api/v1/resources/collections/morning-bakery/items
          </code>{' '}
          and it wraps.
        </p>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const root = canvasElement.firstElementChild as HTMLElement
    const codes = [...canvasElement.querySelectorAll<HTMLElement>('code')]
    await expect(codes).toHaveLength(5)
    for (const code of codes) {
      const style = getComputedStyle(code)
      await expect(mono(style.fontFamily)).toBe(true)
      await expect(style.fontSize).toBe('12.6px')
      await expect(style.backgroundColor).toBe(byTheme('rgb(248, 248, 248)', 'rgb(19, 19, 19)'))
      await expect(style.borderTopWidth).toBe('1px')
      await expect(style.borderTopStyle).toBe('solid')
      await expect(style.borderTopColor).toBe(byTheme('rgb(242, 242, 242)', 'rgb(30, 30, 30)'))
      await expect(style.borderTopLeftRadius).toBe('4px')
      await expect(style.paddingTop).toBe('2px')
      await expect(style.paddingLeft).toBe('4px')
      await expect(style.whiteSpace).toBe('pre-wrap')
    }
    const bold = canvasElement.querySelector<HTMLElement>('strong code')!
    await expect(getComputedStyle(bold).fontWeight).toBe('700')
    const long = codes[4]!
    await expect(long.getClientRects().length).toBeGreaterThan(1)
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
    await expectApprovedLook(canvasElement, 'formatted-text-inline-code', { forcedStates: false })
  },
})

/**
 * A short code block with indentation and a blank line, between a paragraph above and below.
 *
 * @summary a code block
 */
export const CodeBlock = meta.story({
  args: {
    children: (
      <>
        <p>The handler reads the name and answers with a greeting:</p>
        <pre tabIndex={0}>
          <code>{`function greet(name) {
  if (!name) {
    return 'Hello, stranger.'
  }

  return 'Hello, ' + name + '.'
}`}</code>
        </pre>
        <p>An empty name falls back to the first line.</p>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const block = canvasElement.querySelector<HTMLElement>('pre')!
    const style = getComputedStyle(block)
    await expect(mono(style.fontFamily)).toBe(true)
    await expect(style.fontSize).toBe('12.6px')
    await expect(style.lineHeight).toBe('20px')
    await expect(style.backgroundColor).toBe(byTheme('rgb(242, 242, 242)', 'rgb(30, 30, 30)'))
    await expect(style.borderTopWidth).toBe('1px')
    await expect(style.borderTopColor).toBe(byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)'))
    await expect(style.borderTopLeftRadius).toBe('4px')
    await expect(style.paddingTop).toBe('16px')
    await expect(style.paddingLeft).toBe('22.4px')
    await expect(parseFloat(style.marginTop)).toBeCloseTo(12.6, 1)
    await expect(style.marginBottom).toBe('16px')
    await expect(style.overflowX).toBe('auto')
    await expect(style.maxWidth).toBe('100%')

    const code = block.querySelector<HTMLElement>('code')!
    const codeStyle = getComputedStyle(code)
    await expect(codeStyle.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    await expect(codeStyle.borderTopWidth).toBe('0px')
    await expect(codeStyle.paddingTop).toBe('0px')
    await expect(codeStyle.fontSize).toBe('12.6px')
    await expect(codeStyle.whiteSpace).toBe('pre')
    await expect(codeStyle.overflowWrap).toBe('normal')
    // 7 lines of 20px plus the 16px padding above and below and the borders
    await expect(Math.round(block.getBoundingClientRect().height)).toBe(7 * 20 + 32 + 2)
    await expectApprovedLook(canvasElement, 'formatted-text-code-block', { forcedStates: false })
  },
})

/**
 * A table with three columns aligned left, center and right, a header row and four rows, with a
 * link and code in cells.
 *
 * @summary a table
 */
export const Table = meta.story({
  args: {
    children: (
      <>
        <p>The weekend menu:</p>
        <TableScroll label="Weekend menu">
          <table>
            <thead>
              <tr>
                <th align="left">Item</th>
                <th align="center">Size</th>
                <th align="right">Price</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td align="left">Sourdough loaf</td>
                <td align="center">Large</td>
                <td align="right">$8.00</td>
              </tr>
              <tr>
                <td align="left">
                  <a href="https://example.com">Almond croissant</a>
                </td>
                <td align="center">Single</td>
                <td align="right">$4.50</td>
              </tr>
              <tr>
                <td align="left">Rye roll</td>
                <td align="center">
                  <code>6 pack</code>
                </td>
                <td align="right">$9.25</td>
              </tr>
              <tr>
                <td align="left">Morning bun</td>
                <td align="center">Single</td>
                <td align="right">$3.75</td>
              </tr>
            </tbody>
          </table>
        </TableScroll>
        <p>Prices include tax.</p>
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole('region', { name: 'Weekend menu' })
    const regionStyle = getComputedStyle(region)
    await expect(regionStyle.overflowX).toBe('auto')
    await expect(regionStyle.marginBottom).toBe('16px')
    await expect(regionStyle.marginTop).toBe('0px')

    const table = region.querySelector('table')!
    const tableStyle = getComputedStyle(table)
    await expect(tableStyle.borderCollapse).toBe('collapse')
    await expect(tableStyle.wordBreak).toBe('normal')
    await expect(tableStyle.overflowWrap).toBe('normal')
    await expect(Math.round(table.getBoundingClientRect().width)).toBeLessThanOrEqual(
      region.clientWidth,
    )

    const headers = [...table.querySelectorAll<HTMLElement>('th')]
    await expect(
      headers.map((header) => getComputedStyle(header).textAlign.replace('-webkit-', '')),
    ).toEqual(['left', 'center', 'right'])
    for (const header of headers) {
      const style = getComputedStyle(header)
      await expect(style.fontWeight).toBe('700')
      await expect(style.backgroundColor).toBe(byTheme('rgb(248, 248, 248)', 'rgb(19, 19, 19)'))
      await expect(style.padding).toBe('8px')
      await expect(style.borderTopWidth).toBe('0px')
      await expect(style.verticalAlign).toBe('middle')
    }
    const row = table.querySelector('tbody tr')!
    await expect(
      [...row.querySelectorAll<HTMLElement>('td')].map((cell) =>
        getComputedStyle(cell).textAlign.replace('-webkit-', ''),
      ),
    ).toEqual(['left', 'center', 'right'])
    await expect(getComputedStyle(row.querySelector('td')!).backgroundColor).toBe(
      'rgba(0, 0, 0, 0)',
    )
    await expectApprovedLook(canvasElement, 'formatted-text-table', { forcedStates: false })
  },
})

const wideContent = (
  <div style={{ width: 320 }}>
    <FormattedText>
      <TableScroll label="Opening hours">
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>Opens</th>
              <th>Closes</th>
              <th>Kitchen</th>
              <th>Bakery</th>
              <th>Patio</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Monday</td>
              <td>7:00</td>
              <td>15:00</td>
              <td>8:00</td>
              <td>7:00</td>
              <td>Closed</td>
              <td>Short menu</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>
      <TableScroll label="Today's special">
        <table>
          <tbody>
            <tr>
              <th>Special</th>
              <td>
                The almond croissant is baked fresh at dawn. It sells out quickly on weekends, so
                come early.
              </td>
            </tr>
          </tbody>
        </table>
      </TableScroll>
      <pre tabIndex={0}>
        <code>{`const message = 'The bakery opens at seven every morning and the line reaches the sidewalk by eight o clock sharp.'`}</code>
      </pre>
    </FormattedText>
  </div>
)

async function checkWideContent(canvasElement: HTMLElement, keyboard: boolean) {
  const wrapper = canvasElement.firstElementChild as HTMLElement
  const region = canvasElement.querySelector<HTMLElement>('[data-table-scroll]')!
  const block = canvasElement.querySelector<HTMLElement>('pre')!
  await expect(wrapper.scrollWidth).toBeLessThanOrEqual(wrapper.clientWidth)
  await expect(region.scrollWidth).toBeGreaterThan(region.clientWidth)
  await expect(block.scrollWidth).toBeGreaterThan(block.clientWidth)

  const narrow = canvasElement.querySelectorAll<HTMLElement>('[data-table-scroll]')[1]!
  await expect(narrow.scrollWidth).toBeLessThanOrEqual(narrow.clientWidth)
  const text = narrow.querySelector<HTMLElement>('td')!
  await expect(text.getBoundingClientRect().height).toBeGreaterThanOrEqual(60)

  for (const box of [region, block]) {
    box.scrollLeft = 20
    await expect(box.scrollLeft).toBeGreaterThan(0)
    box.scrollLeft = 0
  }

  if (keyboard) {
    region.focus()
    await expect(document.activeElement).toBe(region)
    if (await pressKey('Tab')) await expect(document.activeElement).toBe(narrow)
    if (await pressKey('Tab')) await expect(document.activeElement).toBe(block)
    block.focus()
    await expect(getComputedStyle(block).outlineStyle).toBe('solid')
    await expect(getComputedStyle(block).outlineColor).toBe(
      byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'),
    )
    // WebKit's test browser doesn't scroll a focused box from the arrow keys.
    const arrowsScroll = navigator.userAgent.includes('Chrome/')
    if (arrowsScroll && (await pressKey('ArrowRight')))
      await waitFor(() => expect(block.scrollLeft).toBeGreaterThan(0))
    region.focus()
    if (arrowsScroll && (await pressKey('ArrowRight')))
      await waitFor(() => expect(region.scrollLeft).toBeGreaterThan(0))
  }
}

/**
 * A table with seven columns and a code block with a 120-character line, inside a 320px wrapper.
 * Each scrolls in its own box and the wrapper stays within its width.
 *
 * @summary wide tables and code blocks scroll in their own box
 */
export const WideContent = meta.story({
  tags: HIDDEN,
  render: () => wideContent,
  play: async ({ canvasElement }) => {
    await checkWideContent(canvasElement, false)
    await expectApprovedLook(canvasElement, 'formatted-text-wide-content', { forcedStates: false })
  },
})

/**
 * Tab reaches the table box and then the code block, and the arrow keys scroll each one.
 *
 * @summary keyboard scrolling of wide content
 */
export const WideContentKeyboard = meta.story({
  tags: HIDDEN,
  render: () => wideContent,
  play: withMoves(async ({ canvasElement }) => {
    await checkWideContent(canvasElement, true)
    await interact(async () => {
      const block = canvasElement.querySelector<HTMLElement>('pre')!
      block.focus()
      await expect(block).toHaveFocus()
    })
  }),
})

/**
 * A wide table in the stylesheet Reddit HTML uses outside FormattedText, inside a 240px box. The
 * focusable wrapper is what scrolls, and the table itself does not.
 */
export const RedditHtmlTableScroll = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <FormattedText>
      <div data-reddit-html="" style={{ width: 240 }}>
        <TableScroll label="Wide">
          <table>
            <tbody>
              <tr>
                {Array.from({ length: 8 }, (_, index) => (
                  <td key={index} style={{ whiteSpace: 'nowrap' }}>
                    Column number {index}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </TableScroll>
      </div>
    </FormattedText>
  ),
  play: async ({ canvasElement }) => {
    const wrapper = canvasElement.querySelector<HTMLElement>('[data-table-scroll]')!
    const table = wrapper.querySelector('table')!
    await expect(getComputedStyle(wrapper).overflowX).toBe('auto')
    await expect(wrapper.scrollWidth).toBeGreaterThan(wrapper.clientWidth)
    await expect(getComputedStyle(table).overflowX).toBe('visible')
    await expect(table.scrollWidth).toBeLessThanOrEqual(table.clientWidth)
  },
})

/**
 * A code block after a heading, then a code block that comes first in its parent. The first one
 * keeps 1em of its own font above it, and the one at the top of the text has none.
 *
 * @summary the space above a code block
 */
export const CodeBlockSpacing = meta.story({
  tags: HIDDEN,
  render: () => (
    <div>
      <FormattedText>
        <pre tabIndex={0}>
          <code>first()</code>
        </pre>
        <h3>Second snippet</h3>
        <pre tabIndex={0}>
          <code>second()</code>
        </pre>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const [first, second] = [...canvasElement.querySelectorAll<HTMLElement>('pre')]
    await expect(getComputedStyle(first!).marginTop).toBe('0px')
    await expect(parseFloat(getComputedStyle(second!).marginTop)).toBeCloseTo(12.6, 1)
    await expect(getComputedStyle(second!).marginBottom).toBe('0px')
    const heading = canvasElement.querySelector('h3')!
    await expect(
      second!.getBoundingClientRect().top - heading.getBoundingClientRect().bottom,
    ).toBeCloseTo(12.6, 0)
    await expectApprovedLook(canvasElement, 'formatted-text-code-block-spacing', {
      forcedStates: false,
    })
  },
})

/**
 * A code block and a table box inside a list item, and both inside a quote's plain div, in a
 * 320px wrapper. Outer margins are trimmed at the edges, each long one scrolls in its own box,
 * and nothing is wider than the wrapper.
 *
 * @summary code and tables nested in a list and a quote
 */
export const CodeAndTablesNested = meta.story({
  tags: HIDDEN,
  render: () => (
    <div style={{ width: 320 }}>
      <FormattedText>
        <ul>
          <li>
            <TableScroll label="Nested hours">
              <table>
                <tbody>
                  <tr>
                    <th>Day</th>
                    <td>Monday</td>
                    <td>Tuesday</td>
                    <td>Wednesday</td>
                    <td>Thursday</td>
                    <td>Friday</td>
                    <td>Saturday</td>
                  </tr>
                </tbody>
              </table>
            </TableScroll>
            <pre tabIndex={0}>
              <code>{`const hours = 'The bakery opens at seven every morning and closes at three.'`}</code>
            </pre>
          </li>
        </ul>
        <blockquote>
          <div>
            <TableScroll label="Quoted hours">
              <table>
                <tbody>
                  <tr>
                    <th>Day</th>
                    <td>Monday</td>
                    <td>Tuesday</td>
                    <td>Wednesday</td>
                    <td>Thursday</td>
                    <td>Friday</td>
                    <td>Saturday</td>
                  </tr>
                </tbody>
              </table>
            </TableScroll>
            <pre tabIndex={0}>
              <code>{`const quoted = 'The bakery opens at seven every morning and closes at three.'`}</code>
            </pre>
          </div>
        </blockquote>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const wrapper = canvasElement.firstElementChild as HTMLElement
    await expect(wrapper.scrollWidth).toBeLessThanOrEqual(wrapper.clientWidth)
    const regions = [...canvasElement.querySelectorAll<HTMLElement>('[data-table-scroll]')]
    const blocks = [...canvasElement.querySelectorAll<HTMLElement>('pre')]
    await expect(regions).toHaveLength(2)
    await expect(blocks).toHaveLength(2)
    for (const box of [...regions, ...blocks]) {
      await expect(box.scrollWidth).toBeGreaterThan(box.clientWidth)
      await expect(box.getBoundingClientRect().right).toBeLessThanOrEqual(
        wrapper.getBoundingClientRect().right,
      )
    }
    // First child of its item and of the quote's div: no space above.
    for (const region of regions) {
      await expect(getComputedStyle(region).marginTop).toBe('0px')
    }
    // Last child of its item and of the quote's div: no space below.
    for (const block of blocks) {
      await expect(getComputedStyle(block).marginBottom).toBe('0px')
    }
    // Not first: the code block keeps its 1em above.
    for (const block of blocks) {
      await expect(parseFloat(getComputedStyle(block).marginTop)).toBeCloseTo(12.6, 1)
    }
    await expectApprovedLook(canvasElement, 'formatted-text-code-and-tables-nested', {
      forcedStates: false,
    })
  },
})

const spoilerWord = 'finale'
const spoilerSentence =
  'The lighthouse keeper had been the stranger on the ferry all along, and nobody on the island ever guessed it.'
const spoilerLinkText = 'the harbor map'
const spoilerCode = 'keeper.id'

/** The three spoilers of the spoiler stories, in a 320px wrapper so the long ones wrap. */
function spoilerContent(open: boolean) {
  const fill = (inner: ReactNode) => <Spoiler>{inner}</Spoiler>
  return (
    <div
      ref={(wrapper) => {
        if (!open) return
        for (const input of wrapper?.querySelectorAll<HTMLInputElement>('[data-spoiler] > input') ??
          []) {
          input.checked = true
        }
      }}
      style={{ width: 320 }}
    >
      <FormattedText>
        <p>The {fill(spoilerWord)} was better than the pilot.</p>
        <p>{fill(spoilerSentence)}</p>
        <p>
          {fill(
            <>
              The clue sits on <a href="https://example.com/map">{spoilerLinkText}</a>, next to the
              field <code>{spoilerCode}</code> in the log.
            </>,
          )}
        </p>
      </FormattedText>
    </div>
  )
}

function spoilerLabels(canvasElement: HTMLElement) {
  return [...canvasElement.querySelectorAll<HTMLElement>('label[data-spoiler]')]
}

function spoilerChecks(canvasElement: HTMLElement) {
  return spoilerLabels(canvasElement).map((label) =>
    label.querySelector<HTMLInputElement>('input')!,
  )
}

/**
 * A one-word spoiler, one over a whole sentence that wraps over several lines, and one holding a
 * link and inline code. Each is a solid bar, and its text and link can't be reached.
 *
 * @summary closed spoilers
 */
export const SpoilerClosed = meta.story({
  render: () => spoilerContent(false),
  play: async ({ canvas, canvasElement }) => {
    const labels = spoilerLabels(canvasElement)
    await expect(labels).toHaveLength(3)
    for (const label of labels) {
      const style = getComputedStyle(label)
      await expect(style.backgroundColor).toBe(byTheme('rgb(19, 19, 19)', 'rgb(242, 242, 242)'))
      await expect(style.borderRadius).toBe('2px')
      await expect(style.display).toBe('inline')
      await expect(getComputedStyle(label.querySelector('span')!).visibility).toBe('hidden')
    }
    await expect(labels[1]!.getClientRects().length).toBeGreaterThan(1)
    await expect(canvas.getAllByRole('checkbox', { name: 'Show spoiler' })).toHaveLength(3)
    await expect(canvas.queryByRole('link')).toBeNull()
    await expectApprovedLook(canvasElement, 'formatted-text-spoiler-closed', {
      forcedStates: false,
    })
  },
})

/**
 * The same three spoilers, all open: no bar, the text is shown and the link can be reached.
 *
 * @summary open spoilers
 */
export const SpoilerOpen = meta.story({
  render: () => spoilerContent(true),
  play: async ({ canvas, canvasElement }) => {
    const labels = spoilerLabels(canvasElement)
    await expect(labels).toHaveLength(3)
    for (const label of labels) {
      const span = label.querySelector('span')!
      await atRest(label)
      await waitFor(
        () => expect(getComputedStyle(label).backgroundColor).toBe('rgba(0, 0, 0, 0)'),
        {
          timeout: 3000,
        },
      )
      await waitFor(() => expect(getComputedStyle(span).opacity).toBe('1'), { timeout: 3000 })
      await expect(getComputedStyle(span).visibility).toBe('visible')
    }
    await expect(canvas.getAllByRole('checkbox', { name: 'Show spoiler' })).toHaveLength(3)
    await expect(canvas.getByRole('link', { name: spoilerLinkText })).toBeTruthy()
    await expectApprovedLook(canvasElement, 'formatted-text-spoiler-open', { forcedStates: false })
  },
})

async function expectOpen(check: HTMLInputElement, open: boolean) {
  const label = check.closest('label')!
  const span = label.querySelector('span')!
  await expect(check.checked).toBe(open)
  await expect(getComputedStyle(span).visibility).toBe(open ? 'visible' : 'hidden')
  await atRest(label)
  await waitFor(
    () =>
      expect(getComputedStyle(label).backgroundColor).toBe(
        open ? 'rgba(0, 0, 0, 0)' : byTheme('rgb(19, 19, 19)', 'rgb(242, 242, 242)'),
      ),
    { timeout: 3000 },
  )
}

/**
 * A press opens a spoiler and it stays open after the pointer leaves and focus moves. A second
 * press closes it.
 *
 * @summary press opens and closes a spoiler
 */
export const SpoilerPress = meta.story({
  tags: HIDDEN,
  render: () => spoilerContent(false),
  play: withMoves(async ({ canvasElement }) => {
    const [check] = spoilerChecks(canvasElement)
    const label = spoilerLabels(canvasElement)[0]!
    await expectOpen(check!, false)
    await interact(async () => {
      const box = label.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      if (!(await clickAt(x, y))) return
      await expectOpen(check!, true)
      await clickAt(2, 2)
      await expectOpen(check!, true)
      await clickAt(x, y)
      await expectOpen(check!, false)
    })
  }),
})

/**
 * Space opens and closes a focused spoiler and the focus ring shows on its bar. Tab skips the
 * link while its spoiler is closed and reaches it once open.
 *
 * @summary keyboard use of a spoiler
 */
export const SpoilerKeyboard = meta.story({
  tags: HIDDEN,
  render: () => spoilerContent(false),
  play: withMoves(async ({ canvas, canvasElement }) => {
    const checks = spoilerChecks(canvasElement)
    await interact(async () => {
      if (!(await pressKey('Tab'))) return
      // WebKit's Tab skips checkboxes unless the system setting is on, so focus it there.
      if (document.activeElement !== checks[0]) checks[0]!.focus()
      await expect(checks[0]).toHaveFocus()
      await pressKey('Space')
      await expectOpen(checks[0]!, true)
      await expect(getComputedStyle(checks[0]!.closest('label')!).outlineStyle).toBe('solid')
      await pressKey('Space')
      await expectOpen(checks[0]!, false)
      checks[2]!.focus()
      await pressKey('Tab')
      await expect(canvas.queryByRole('link')).toBeNull()
      await expect(canvasElement.querySelector('a')).not.toHaveFocus()
      checks[2]!.focus()
      await pressKey('Space')
      await expectOpen(checks[2]!, true)
      await expect(getComputedStyle(checks[2]!.closest('label')!).outlineStyle).toBe('solid')
      const link = canvas.getByRole('link', { name: spoilerLinkText })
      await pressKey('Tab')
      // WebKit's Tab skips links unless the system setting is on, so only Chromium lands here.
      if (navigator.userAgent.includes('Chrome/')) await expect(link).toHaveFocus()
    })
  }),
})

/** Presses the point and checks it opened the spoiler, then closes it from code. */
async function pressOpens(point: { x: number; y: number }, check: HTMLInputElement) {
  const before = location.href
  if (!(await clickAt(point.x, point.y))) return
  await expectOpen(check, true)
  await expect(location.href).toBe(before)
  check.click()
  await expectOpen(check, false)
}

/**
 * In spoilers that wrap, a press on the first line, the last line and right on top of the
 * hidden link each open the spoiler, and the link is not followed.
 *
 * @summary pressing a wrapped spoiler
 */
export const SpoilerWrapped = meta.story({
  tags: HIDDEN,
  render: () => spoilerContent(false),
  play: withMoves(async ({ canvasElement }) => {
    const [, sentence, linked] = spoilerLabels(canvasElement)
    const [, sentenceCheck, linkedCheck] = spoilerChecks(canvasElement)
    await interact(async () => {
      for (const [label, check] of [
        [sentence!, sentenceCheck!],
        [linked!, linkedCheck!],
      ] as const) {
        const lines = [...label.getClientRects()]
        await expect(lines.length).toBeGreaterThan(1)
        for (const line of [lines[0]!, lines[lines.length - 1]!]) {
          await pressOpens({ x: line.left + line.width / 2, y: line.top + line.height / 2 }, check)
        }
      }
      const link = linked!.querySelector('a')!.getBoundingClientRect()
      await pressOpens(
        { x: link.left + link.width / 2, y: link.top + link.height / 2 },
        linkedCheck!,
      )
    })
  }),
})

/**
 * The same spoilers as plain HTML one div deeper, the way reddit's own markup arrives. A press
 * opens one and its link can then be reached.
 *
 * @summary spoilers in plain HTML
 */
export const SpoilerPlainMarkup = meta.story({
  tags: HIDDEN,
  render: () => (
    <div style={{ width: 320 }}>
      <FormattedText>
        <div>
          <p>
            The{' '}
            <label data-spoiler="">
              <input aria-label="Show spoiler" autoComplete="off" type="checkbox" />
              <span>
                clue is on <a href="https://example.com/map">{spoilerLinkText}</a>
              </span>
            </label>{' '}
            in the log.
          </p>
        </div>
      </FormattedText>
    </div>
  ),
  play: withMoves(async ({ canvas, canvasElement }) => {
    const [check] = spoilerChecks(canvasElement)
    await expectOpen(check!, false)
    await expect(canvas.queryByRole('link')).toBeNull()
    await interact(async () => {
      const box = spoilerLabels(canvasElement)[0]!.getBoundingClientRect()
      if (!(await clickAt(box.left + box.width / 2, box.top + box.height / 2))) return
      await expectOpen(check!, true)
      await expect(canvas.getByRole('link', { name: spoilerLinkText })).toBeTruthy()
    })
  }),
})

const tallShot = sampleImage('9-16')
const wideClip = sampleVideo('16-9')
const tallClip = sampleVideo('9-16')

function InlineGif({ clip, alt }: { clip: ReturnType<typeof sampleVideo>; alt: string }) {
  const scale = 240 / Math.max(clip.width, clip.height)
  return (
    <span data-inline-media="">
      <video
        aria-label={alt}
        autoPlay
        height={Math.round(clip.height * scale)}
        loop
        muted
        playsInline
        poster={clip.poster}
        preload="metadata"
        src={clip.src}
        width={Math.round(clip.width * scale)}
      />
    </span>
  )
}

function pictureChildren() {
  return (
    <>
      <p>The harbor looked like this when the fog lifted on Sunday morning.</p>
      <p>
        <InlinePicture height={800} shot={wideShot} width={1200} />
      </p>
      <p>The same trip, from the other side of the bay.</p>
      <p>
        <InlinePicture height={1600} shot={tallShot} width={900} />
      </p>
    </>
  )
}

async function loaded(canvasElement: HTMLElement) {
  const images = [...canvasElement.querySelectorAll('img')]
  await Promise.all(
    images.map(async (image) => {
      image.loading = 'eager'
      await image.decode()
    }),
  )
}

/**
 * Pictures inside a comment: 240px wide at most, the height from the picture's own shape, 4px
 * corners, and the paragraph's usual 16px below.
 *
 * @summary pictures in a comment at 240px
 */
export const Picture = meta.story({
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText>{pictureChildren()}</FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    const images = [...canvasElement.querySelectorAll('img')]
    await expect(images).toHaveLength(2)
    await expect(boxOf(images[0]!)).toEqual({ width: 240, height: 160 })
    await expect(boxOf(images[1]!)).toEqual({ width: 240, height: 427 })
    for (const image of images) {
      await expect(getComputedStyle(image).borderRadius).toBe('4px')
      await expect(getComputedStyle(image.parentElement!).borderRadius).toBe('4px')
    }
    const paragraph = images[0]!.closest('p')!
    const gap =
      paragraph.nextElementSibling!.getBoundingClientRect().top -
      images[0]!.getBoundingClientRect().bottom
    await expect(Math.round(gap)).toBe(16)
    await expectApprovedLook(canvasElement, 'formatted-text-picture', {
      forcedStates: false,
    })
  },
})

/**
 * The same pictures in a post, in a wrapper 640px wide at most: the wide one fills the text, the
 * corners are square, and the tall one never goes wider than the text.
 *
 * @summary pictures in a post at full width
 */
export const PictureInPost = meta.story({
  tags: HIDDEN,
  render: () => (
    <div style={{ width: '100%', maxWidth: 640 }}>
      <FormattedText place="post">{pictureChildren()}</FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    const text = canvasElement.querySelector<HTMLElement>('[data-place]')!
    const textBox = text.getBoundingClientRect()
    const [wide, tall] = [...canvasElement.querySelectorAll('img')]
    await expect(boxOf(wide!).width).toBe(Math.round(textBox.width))
    for (const image of [wide!, tall!]) {
      await expect(getComputedStyle(image).borderRadius).toBe('0px')
      await expect(getComputedStyle(image.parentElement!).borderRadius).toBe('0px')
      await expect(image.getBoundingClientRect().width).toBeLessThanOrEqual(textBox.width)
    }
    await expectApprovedLook(canvasElement, 'formatted-text-picture-in-post', {
      forcedStates: false,
    })
  },
})

/** In a post, a picture and a GIF smaller than the text keep their own width and sit centered. */
export const SmallPictureInPost = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText place="post">
        <p>
          <InlinePicture height={533} shot={tallShot} width={300} />
        </p>
        <p>
          <span data-inline-media="">
            <video
              aria-label="A bumblebee on flowers"
              autoPlay
              height={135}
              loop
              muted
              playsInline
              poster={wideClip.poster}
              preload="metadata"
              src={wideClip.src}
              width={240}
            />
          </span>
        </p>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    const textBox = canvasElement
      .querySelector<HTMLElement>('[data-place]')!
      .getBoundingClientRect()
    const picture = canvasElement.querySelector('img')!
    const gif = canvasElement.querySelector('video')!
    for (const [media, width] of [
      [picture, 300],
      [gif, 240],
    ] as const) {
      const box = media.getBoundingClientRect()
      await expect(box.width).toBeLessThan(textBox.width)
      await expect(Math.round(box.width)).toBe(width)
      await expect(
        Math.abs(box.left - textBox.left - (textBox.right - box.right)),
      ).toBeLessThanOrEqual(1)
    }
  },
})

/**
 * Two GIFs in a comment, a wide and a tall one: 240x135 and 135x240, muted and looping with no
 * controls.
 *
 * @summary looping GIFs in a comment
 */
export const Gif = meta.story({
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText>
        <p>
          <InlineGif alt="A bumblebee on flowers" clip={wideClip} />
        </p>
        <p>
          <InlineGif alt="A frozen waterfall" clip={tallClip} />
        </p>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const [wide, tall] = [...canvasElement.querySelectorAll('video')]
    await expect(boxOf(wide!)).toEqual({ width: 240, height: 135 })
    await expect(boxOf(tall!)).toEqual({ width: 135, height: 240 })
    for (const video of [wide!, tall!]) {
      await expect(video.muted).toBe(true)
      await expect(video.loop).toBe(true)
      await expect(video.controls).toBe(false)
    }
  },
})

/** At 200px wide, in a comment and in a post, no picture or GIF is wider than the text. */
export const MediaInNarrowColumn = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: 200 }}>
      {(['comment', 'post'] as const).map((place) => (
        <FormattedText key={place} place={place}>
          <p>
            <InlinePicture height={800} shot={wideShot} width={1200} />
          </p>
          <p>
            <InlinePicture height={1600} shot={tallShot} width={900} />
          </p>
          <p>
            <InlineGif alt="A bumblebee on flowers" clip={wideClip} />
          </p>
        </FormattedText>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    for (const text of canvasElement.querySelectorAll<HTMLElement>('[data-place]')) {
      const limit = text.getBoundingClientRect().right
      await expect(text.getBoundingClientRect().width).toBe(200)
      for (const media of text.querySelectorAll('a, img, video')) {
        await expect(media.getBoundingClientRect().right).toBeLessThanOrEqual(limit)
        await expect(media.getBoundingClientRect().width).toBeLessThanOrEqual(200)
      }
      await expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
    }
  },
})

/**
 * A picture whose file never arrives still holds its 240px box and the height from its shape.
 * Safari doesn't hold the height of a picture that failed to load, so the height is checked in
 * Chromium only.
 */
export const PictureNeverArrives = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText>
        <p>
          <InlinePicture
            height={800}
            shot={wideShot}
            src="data:image/jpeg;base64,AAAA"
            width={1200}
          />
        </p>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const image = canvasElement.querySelector('img')!
    await waitFor(() => expect(image.complete).toBe(true))
    await expect(image.naturalWidth).toBe(0)
    await expect(boxOf(image).width).toBe(240)
    // WebKit drops the shape of a picture that failed to load and sizes it to its alt text.
    if (navigator.userAgent.includes('Chrome/')) await expect(boxOf(image).height).toBe(160)
  },
})

/** A picture with no width and height shows at its own size, 240px wide at most. */
export const PictureWithoutSize = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText>
        <p>
          <InlinePicture shot={wideShot} />
        </p>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    const image = canvasElement.querySelector('img')!
    await expect(boxOf(image).width).toBe(Math.min(image.naturalWidth, 240))
    await expect(boxOf(image).width).toBeLessThanOrEqual(240)
  },
})

/** The link around a picture has the picture's box, so its focus ring fits the corners. */
export const PictureFocusRing = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText>
        <p>
          <InlinePicture height={800} shot={wideShot} width={1200} />
        </p>
      </FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    const link = canvasElement.querySelector('a')!
    const image = canvasElement.querySelector('img')!
    await expect(link.getBoundingClientRect().toJSON()).toEqual(
      image.getBoundingClientRect().toJSON(),
    )
    await expect(getComputedStyle(link).borderRadius).toBe(getComputedStyle(image).borderRadius)
  },
})

/** The top-level blocks of a text, so the gap from each to the next can be measured. */
function blocksOf(root: HTMLElement) {
  return [...root.children] as HTMLElement[]
}

/** Nothing is wider than the text, except what sits inside a code block or a table's scroller. */
async function expectInsideText(root: HTMLElement) {
  const limit = Math.ceil(root.getBoundingClientRect().right)
  for (const part of root.querySelectorAll('*')) {
    if (part.closest('pre, [data-table-scroll]')) continue
    await expect(Math.floor(part.getBoundingClientRect().right)).toBeLessThanOrEqual(limit)
  }
  for (const scroller of root.querySelectorAll<HTMLElement>('pre, [data-table-scroll]')) {
    await expect(Math.floor(scroller.getBoundingClientRect().right)).toBeLessThanOrEqual(limit)
  }
}

/** Reads the first paragraph's color and font from a text of its own, outside any comment. */
function standaloneLook() {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    flushSync(() => root.render(<FormattedText>{everythingText()}</FormattedText>))
    const paragraph = host.querySelector('p')!
    const style = getComputedStyle(paragraph)
    return {
      color: style.color,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      fontWeight: style.fontWeight,
    }
  } finally {
    flushSync(() => root.unmount())
    host.remove()
  }
}

/**
 * One long comment with every block: a heading, paragraphs with each inline style, nested lists,
 * a quote, a rule, a code block, a table, a closed spoiler and a picture. Blocks sit 16px apart
 * and nothing is wider than the text, except inside the code block and the table.
 *
 * @summary every block in one text
 */
export const Everything = meta.story({
  tags: HIDDEN,
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      <FormattedText>{everythingText()}</FormattedText>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    const root = canvasElement.querySelector<HTMLElement>('[data-place]')!
    const blocks = blocksOf(root)
    await expect(blocks.map((block) => block.tagName.toLowerCase())).toEqual([
      'h2',
      'p',
      'p',
      'ul',
      'blockquote',
      'hr',
      'p',
      'pre',
      'p',
      'div',
      'p',
      'p',
    ])
    // The gap between neighbours is what the margins say, so no rule hides one of them.
    for (const [index, block] of blocks.slice(0, -1).entries()) {
      const next = blocks[index + 1]!
      const gap = next.getBoundingClientRect().top - block.getBoundingClientRect().bottom
      const margins = Math.max(
        parseFloat(getComputedStyle(block).marginBottom),
        parseFloat(getComputedStyle(next).marginTop),
      )
      await expect(Math.round(gap * 10) / 10).toBeCloseTo(margins, 0)
    }
    // Paragraph to paragraph, code block and table to the paragraph after: the 16px of each story.
    const gapBetween = (above: Element, below: Element) =>
      Math.round(below.getBoundingClientRect().top - above.getBoundingClientRect().bottom)
    await expect(gapBetween(blocks[1]!, blocks[2]!)).toBe(16)
    await expect(gapBetween(blocks[7]!, blocks[8]!)).toBe(16)
    await expect(gapBetween(blocks[9]!, blocks[10]!)).toBe(16)
    await expect(gapBetween(blocks[10]!, blocks[11]!)).toBe(16)

    await expect(
      canvasElement.querySelectorAll('label[data-spoiler] > input:checked'),
    ).toHaveLength(0)
    await expect(canvasElement.querySelectorAll('img')).toHaveLength(1)
    await expectInsideText(root)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectApprovedLook(canvasElement, 'formatted-text-everything', { forcedStates: false })
  },
})

/**
 * The same text as the body of a real comment: links underlined, a 16px gap between paragraphs,
 * and the color and font of the text on its own.
 *
 * @summary the long text inside a comment
 */
export const InComment = meta.story({
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      {commentWith('incomment', 0, everythingText())}
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await loaded(canvasElement)
    const link = canvas.getByRole('link', { name: 'the fern society page' })
    await expect(getComputedStyle(link).textDecorationLine).toBe('underline')
    await expect(getComputedStyle(link).color).toBe(
      byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'),
    )
    const text = canvasElement.querySelector<HTMLElement>('[data-place]')!
    const [first, second] = [...text.querySelectorAll<HTMLElement>(':scope > p')]
    await expect(
      Math.round(second!.getBoundingClientRect().top - first!.getBoundingClientRect().bottom),
    ).toBe(16)
    const look = standaloneLook()
    const style = getComputedStyle(first!)
    await expect({
      color: style.color,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      fontWeight: style.fontWeight,
    }).toEqual(look)
    await expect(style.color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))
    await expectInsideText(text)
    await expectApprovedLook(canvasElement, 'formatted-text-in-comment', { forcedStates: false })
  },
})

/**
 * Pressing a spoiler, the code block or the table in a comment, which has a reply, opens the
 * spoiler and never folds the comment.
 */
export const InCommentSpoilerPress = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: '100%', maxWidth: 400 }}>
      {commentWith(
        'incomment',
        0,
        everythingText(),
        commentWith('inreply', 1, <p>I would go up one pot size only.</p>),
      )}
    </div>
  ),
  play: withMoves(async ({ canvasElement }) => {
    await loaded(canvasElement)
    const article = canvasElement.querySelector<HTMLElement>('article')!
    const folds = article.querySelector<HTMLDetailsElement>(':scope > details')!
    await expect(folds).not.toBeNull()
    await expect(folds.open).toBe(true)
    const check = article.querySelector<HTMLInputElement>('label[data-spoiler] > input')!
    await expect(check.checked).toBe(false)
    const targets = [
      check.closest('label')!,
      article.querySelector<HTMLElement>('pre')!,
      article.querySelector<HTMLElement>('[data-table-scroll]')!,
    ]
    await interact(async () => {
      for (const target of targets) {
        target.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = target.getClientRects()[0]!
        // The click point is measured from the top of the page, which has scrolled.
        const x = box.left + scrollX + box.width / 2
        const y = box.top + scrollY + box.height / 2
        if (!(await clickAt(x, y))) return
        await expect(folds.open).toBe(true)
        await expect(article.querySelector('[data-place]')!.checkVisibility()).toBe(true)
        if (target === targets[0]) await waitFor(() => expect(check.checked).toBe(true))
      }
      await expect(check.checked).toBe(true)
    })
  }),
})

/**
 * The same text in a comment ten levels deep, on a 320px phone (a 288px column, 448px from 768px).
 * The page never scrolls sideways, the code block and table scroll inside themselves and the
 * picture fits the column.
 *
 * @summary the long text in a comment ten levels deep at 320px
 */
export const InDeepComment = meta.story({
  tags: HIDDEN,
  render: () => (
    <CommentThread label="Comments">{deepChain(isWide() ? 4 : 3, everythingText())}</CommentThread>
  ),
  decorators: [inDeepColumn(448, 288)],
  play: async ({ canvasElement }) => {
    await loaded(canvasElement)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    const article = canvasElement.querySelector<HTMLElement>(`#c-deep${isWide() ? 4 : 3}`)!
    const text = article.querySelector<HTMLElement>('[data-place]')!
    const column = article.getBoundingClientRect()
    const pre = text.querySelector<HTMLElement>('pre')!
    const scroller = text.querySelector<HTMLElement>('[data-table-scroll]')!
    for (const box of [pre, scroller]) {
      await expect(box.getBoundingClientRect().right).toBeLessThanOrEqual(
        text.getBoundingClientRect().right + 1,
      )
      await expect(box.scrollWidth, box.tagName).toBeGreaterThan(box.clientWidth)
      await expect(getComputedStyle(box).overflowX).toBe('auto')
    }
    const image = text.querySelector('img')!
    await expect(image.getBoundingClientRect().right).toBeLessThanOrEqual(
      text.getBoundingClientRect().right + 1,
    )
    await expect(image.getBoundingClientRect().right).toBeLessThanOrEqual(column.right + 1)
    await expect(image.getBoundingClientRect().width).toBeLessThanOrEqual(240)
    await expectInsideText(text)
    await expectApprovedLook(canvasElement, 'formatted-text-in-deep-comment', {
      forcedStates: false,
    })
  },
})
