import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FormattedText } from '@/components/design/formatted-text'
import { byTheme, expectApprovedLook } from '@/components/design/story/play'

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
