// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Choice } from '@/components/design/ui/choice'

afterEach(cleanup)

describe('choice', () => {
  it('is a native radio inside a label, so the whole row picks it', () => {
    render(<Choice label="Spam" name="reason" value="spam" />)
    const radio = screen.getByRole('radio', { name: 'Spam' }) as HTMLInputElement
    expect(radio.type).toBe('radio')
    expect(radio.closest('label')).not.toBeNull()
    expect(radio.name).toBe('reason')
    expect(radio.value).toBe('spam')
  })

  it('passes required, disabled and the starting pick to the radio', () => {
    render(
      <>
        <Choice defaultChecked label="One" name="n" required value="1" />
        <Choice disabled label="Two" name="n" value="2" />
      </>,
    )
    const one = screen.getByRole('radio', { name: 'One' }) as HTMLInputElement
    const two = screen.getByRole('radio', { name: 'Two' }) as HTMLInputElement
    expect(one.checked).toBe(true)
    expect(one.required).toBe(true)
    expect(two.disabled).toBe(true)
  })

  it('picks one option of a group and sends its value with the form', () => {
    render(
      <form data-testid="form">
        <Choice label="One" name="n" value="1" />
        <Choice label="Two" name="n" value="2" />
      </form>,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Two' }))
    const data = new FormData(screen.getByTestId('form') as HTMLFormElement)
    expect(data.get('n')).toBe('2')
  })
})
