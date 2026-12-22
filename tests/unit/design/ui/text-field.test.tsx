// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { TextField } from '@/components/design/ui/text-field'

afterEach(cleanup)

function describedBy(element: HTMLElement) {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
}

describe('text field', () => {
  it('is a native input in a plain form, with the props a form needs passed through', () => {
    render(
      <form>
        <TextField
          autoComplete="email"
          defaultValue="a@b.co"
          inputMode="email"
          label="Email"
          name="email"
          required
          type="email"
        />
      </form>,
    )
    const input = screen.getByRole('textbox', { name: /Email/ })
    expect(input.tagName).toBe('INPUT')
    expect(input.getAttribute('name')).toBe('email')
    expect(input.getAttribute('type')).toBe('email')
    expect(input.getAttribute('autocomplete')).toBe('email')
    expect(input.getAttribute('inputmode')).toBe('email')
    expect((input as HTMLInputElement).required).toBe(true)
    expect((input as HTMLInputElement).value).toBe('a@b.co')
  })

  it('is a textarea when it has several lines', () => {
    render(<TextField label="About" multiline name="about" rows={4} />)
    const field = screen.getByRole('textbox', { name: 'About' })
    expect(field.tagName).toBe('TEXTAREA')
    expect(field.getAttribute('rows')).toBe('4')
  })

  it('names the field by its label, and a label-less field by its aria-label', () => {
    const { rerender } = render(<TextField label="Name" />)
    expect(screen.getByLabelText('Name').tagName).toBe('INPUT')
    rerender(<TextField aria-label="Search" />)
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeTruthy()
    expect(document.querySelector('label')).toBeNull()
  })

  it('needs an accessible name', () => {
    // @ts-expect-error a field with no label and no aria-label has no accessible name
    render(<TextField name="x" />)
  })

  it('gives a placeholder to a labelled field so CSS can tell when it is empty', () => {
    const { rerender } = render(<TextField label="Name" />)
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe(' ')
    rerender(<TextField label="Name" placeholder="Jane" />)
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe('Jane')
    rerender(<TextField aria-label="Name" />)
    expect(screen.getByRole('textbox').hasAttribute('placeholder')).toBe(false)
  })

  it('marks a required field in red without reading the mark twice', () => {
    render(<TextField label="Name" required />)
    const mark = screen.getByText('*')
    expect(mark.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeTruthy()
  })

  it('ties a hint to the field', () => {
    render(<TextField hint="Use your real name" label="Name" />)
    expect(describedBy(screen.getByRole('textbox'))).toEqual(['Use your real name'])
  })

  it('ties an error to the field, marks it invalid and draws the icon, instead of the hint', () => {
    const { container } = render(
      <TextField error="Too short" hint="Use your real name" label="Name" />,
    )
    const input = screen.getByRole('textbox')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(describedBy(input)).toEqual(['Too short'])
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('viewBox')).toBe('0 0 20 20')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
  })

  it('has no invalid mark or description with nothing to say', () => {
    render(<TextField label="Name" />)
    const input = screen.getByRole('textbox')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    expect(input.hasAttribute('aria-describedby')).toBe(false)
  })

  it('gives every field its own ids', () => {
    render(
      <>
        <TextField hint="a" label="One" />
        <TextField hint="b" label="Two" />
      </>,
    )
    const [one, two] = screen.getAllByRole('textbox')
    expect(one!.id).not.toBe(two!.id)
    expect(one!.getAttribute('aria-describedby')).not.toBe(two!.getAttribute('aria-describedby'))
  })

  it('disables the field', () => {
    render(<TextField disabled label="Name" />)
    expect((screen.getByRole('textbox') as HTMLInputElement).disabled).toBe(true)
  })

  describe('character count', () => {
    it('shows only the limit before script runs, and the browser enforces it', () => {
      const html = renderToString(<TextField defaultValue="hello" label="Bio" maxLength={300} />)
      expect(html).toContain('Max 300')
      expect(html).not.toContain('5 / 300')
      expect(html).toMatch(/maxLength="300"/)
    })

    it('counts the default value, typing and a form reset', async () => {
      render(
        <form>
          <TextField defaultValue="hello" label="Bio" maxLength={300} />
          <button type="reset">Reset</button>
        </form>,
      )
      const input = screen.getByRole('textbox') as HTMLInputElement
      expect(describedBy(input)).toEqual(['5 / 300'])
      fireEvent.input(input, { target: { value: 'hello world' } })
      expect(describedBy(input)).toEqual(['11 / 300'])
      await act(async () => {
        input.form!.reset()
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(describedBy(input)).toEqual(['5 / 300'])
    })

    it('follows a controlled value that a parent sets or clears in code', () => {
      function Controlled({ value }: { value: string }) {
        return <TextField label="Bio" maxLength={300} onChange={() => {}} value={value} />
      }
      const { rerender } = render(<Controlled value="hello" />)
      const input = screen.getByRole('textbox') as HTMLInputElement
      expect(describedBy(input)).toEqual(['5 / 300'])
      rerender(<Controlled value="hello world" />)
      expect(describedBy(input)).toEqual(['11 / 300'])
      rerender(<Controlled value="" />)
      expect(describedBy(input)).toEqual(['0 / 300'])
    })

    it('is not a live region, so a screen reader stays quiet while typing', () => {
      const { container } = render(<TextField label="Bio" maxLength={20} />)
      expect(container.querySelector('[aria-live], [role="status"]')).toBeNull()
    })

    it('shows no count without a limit', () => {
      render(<TextField label="Bio" />)
      expect(screen.queryByText(/\//)).toBeNull()
    })
  })
})
