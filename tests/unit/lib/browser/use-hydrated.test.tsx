import { createElement } from 'react'
// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { useHydrated } from '@/lib/browser/use-hydrated'

describe('useHydrated', () => {
  it('is false in server HTML and true in the browser', () => {
    function Probe() {
      return createElement('p', null, String(useHydrated()))
    }

    expect(renderToString(createElement(Probe))).toBe('<p>false</p>')
    expect(renderHook(() => useHydrated()).result.current).toBe(true)
  })
})
