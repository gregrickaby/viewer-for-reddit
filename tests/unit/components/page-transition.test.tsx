import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { PageTransition } from '@/components/motion/transitions'

const css = readFileSync(
  fileURLToPath(new URL('../../../app/styles/base.css', import.meta.url)),
  'utf8',
)

describe('PageTransition', () => {
  it('names nothing, so the page is never snapshotted at its full height', () => {
    const element = PageTransition({ children: 'page' })
    const props = element.props as Record<string, unknown>

    expect(props.default).toBe('none')
    for (const prop of ['enter', 'exit', 'update', 'share', 'name']) {
      expect(props).not.toHaveProperty(prop)
    }
  })

  it('slides the root snapshot for each direction of travel', () => {
    for (const type of ['nav-forward', 'nav-back']) {
      for (const side of ['old', 'new']) {
        const selector = `:root:active-view-transition-type(${type})::view-transition-${side}(root)`
        const match = new RegExp(`${selector.replace(/[()]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)

        expect(match, selector).not.toBeNull()
        expect(match![1]).toContain('slide-x')
      }
    }
  })
})
