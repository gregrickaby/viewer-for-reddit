// @vitest-environment happy-dom
import { act, cleanup } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { NextInput } from '@/components/islands/next-input'

const input = <NextInput form="sign-in" value="/r/pics" />
let root: Root | undefined

afterEach(async () => {
  await act(async () => root?.unmount())
  cleanup()
  document.body.replaceChildren()
})

/** The page as the server sends it. */
function serve() {
  const container = document.body.appendChild(document.createElement('div'))
  container.innerHTML = renderToString(input)
  return container
}

describe('the next input of a sign-in form', () => {
  it('names its form in the server HTML, for a browser without JavaScript', () => {
    const field = serve().querySelector('input')
    expect(field?.getAttribute('form')).toBe('sign-in')
    expect(field?.getAttribute('value')).toBe('/r/pics')
  })

  it('belongs to the form around it once hydrated', async () => {
    const container = serve()
    await act(async () => {
      root = hydrateRoot(container, input)
    })
    const field = container.querySelector('input')
    expect(field?.hasAttribute('form')).toBe(false)
    expect(field?.getAttribute('value')).toBe('/r/pics')
  })
})
