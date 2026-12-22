/**
 * A screen that is a whole document of its own, such as the offline screen: it draws in a frame,
 * so Storybook's styles can't reach it. It follows the frame's color scheme.
 */
export function DocumentFrame({ html }: { html: string }) {
  return (
    <iframe
      srcDoc={html}
      style={{ border: 0, display: 'block', inlineSize: '100%', blockSize: '100vh' }}
      title="Screen"
    />
  )
}
