import { sampleImage } from '@/components/design/story/sample-media'
/* oxlint-disable nextjs/no-img-element, jsx-a11y/no-noninteractive-tabindex -- the samples write the plain markup Reddit's text carries */
import { Spoiler, TableScroll } from '@/components/design/ui/formatted-text'

export const wideShot = sampleImage('3-2')

/** A picture inside a paragraph, as Reddit's text carries it: a link around an `img` that holds its space. */
export function InlinePicture({
  shot,
  width,
  height,
  src = shot.src,
}: {
  shot: ReturnType<typeof sampleImage>
  width?: number
  height?: number
  src?: string
}) {
  return (
    <span data-inline-media="">
      <a href="https://example.com/photo" rel="noopener noreferrer" target="_blank">
        <img
          alt={shot.alt}
          decoding="async"
          height={height}
          loading="lazy"
          src={src}
          width={width}
        />
      </a>
    </span>
  )
}

/**
 * One long text with every block: heading, paragraphs with each inline style, nested lists, a
 * quote, a rule, a code block, a table, a closed spoiler and a picture. The same text goes on
 * its own and in a comment.
 */
export function everythingText() {
  return (
    <>
      <h2>Repotting a rootbound fern</h2>
      <p>
        Root rot is the <strong>most likely</strong> cause. A fern that has outgrown its pot dries
        out in a <em>day</em> and then sits in a soggy mat of roots, so the yellow fronds are a
        symptom, not the <s>problem</s> cause.
      </p>
      <p>
        Mine needed a pot one size up<sup>1</sup>, and I kept the old soil mix in{' '}
        <code>soil.txt</code>. The full guide is on{' '}
        <a href="https://example.com/ferns/repotting">the fern society page</a>.
      </p>
      <ul>
        <li>Soak the root ball for ten minutes.</li>
        <li>
          Tease the roots apart:
          <ul>
            <li>
              Trim anything brown
              <ol>
                <li>Use clean scissors</li>
                <li>Wipe them between cuts</li>
              </ol>
            </li>
            <li>Leave the white roots alone</li>
          </ul>
        </li>
        <li>Go up one pot size only.</li>
      </ul>
      <blockquote>
        <p>
          Keep it out of direct sun for a week afterwards, and water only when the top inch is dry.
        </p>
      </blockquote>
      <hr />
      <p>The mix I use, written down so I stop forgetting it:</p>
      <pre tabIndex={0}>
        <code>{`mix = {
  bark: 2, // orchid bark, chopped fine, soaked overnight and drained
  perlite: 1,
  peat: 3,
}`}</code>
      </pre>
      <p>What each batch cost me this spring:</p>
      <TableScroll label="Potting costs">
        <table>
          <thead>
            <tr>
              <th align="left">Item</th>
              <th align="center">Amount</th>
              <th align="right">Price</th>
              <th align="left">Where I bought it</th>
              <th align="left">Order number</th>
              <th align="left">Delivery window</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td align="left">Orchid bark</td>
              <td align="center">4 quarts</td>
              <td align="right">$9.00</td>
              <td align="left">The garden center on Elm Street</td>
              <td align="left">FERN-2026-0417</td>
              <td align="left">Thursday-morning</td>
            </tr>
            <tr>
              <td align="left">Perlite</td>
              <td align="center">2 quarts</td>
              <td align="right">$5.50</td>
              <td align="left">The hardware store by the bridge</td>
              <td align="left">FERN-2026-0418</td>
              <td align="left">Friday-afternoon</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>
      <p>
        The new frond that opened last week is <Spoiler>bigger than any of the old ones</Spoiler>.
      </p>
      <p>
        <InlinePicture height={800} shot={wideShot} width={1200} />
      </p>
    </>
  )
}
