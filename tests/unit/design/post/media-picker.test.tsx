import type { ComponentProps } from 'react'
// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MediaPicker, type PickedFile } from '@/components/design/post/media-picker'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const file = (more: Partial<PickedFile> = {}): PickedFile => ({
  id: '1',
  name: 'a.png',
  kind: 'image',
  status: 'done',
  progress: 100,
  caption: '',
  src: '/a.png',
  ...more,
})

function show(props: Partial<ComponentProps<typeof MediaPicker>> = {}) {
  const calls = {
    onAdd: vi.fn(),
    onCaption: vi.fn(),
    onMove: vi.fn(),
    onPoster: vi.fn(),
    onRemove: vi.fn(),
    onRetry: vi.fn(),
  }
  const view = render(<MediaPicker accept="image/png" items={[]} {...calls} {...props} />)
  return { ...calls, ...view }
}

const input = () => screen.getByLabelText('Add images or video', { selector: 'input' })
const picked = new File(['x'], 'b.png', { type: 'image/png' })

describe('MediaPicker', () => {
  it('passes on the files picked, from a button the keyboard reaches', () => {
    const { onAdd } = show()
    const click = vi.spyOn(input() as HTMLInputElement, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Add images or video' }))
    expect(click).toHaveBeenCalled()
    fireEvent.change(input(), { target: { files: [picked] } })
    expect(onAdd).toHaveBeenCalledWith([picked])
    fireEvent.change(input(), { target: { files: null } })
    expect(onAdd).toHaveBeenLastCalledWith([])
  })

  it('leaves dragged text and pasted text alone, and ignores a paste while hidden', () => {
    const { container, onAdd } = show()
    const drop = screen.getByText(/Drag, drop or paste/).parentElement!
    fireEvent.dragOver(drop, { dataTransfer: { types: ['text/plain'] } })
    expect(drop.dataset.over).toBeUndefined()
    fireEvent.dragOver(drop, { dataTransfer: { types: ['Files'] } })
    // Moving onto the area's own button is not leaving it.
    const inside = new Event('dragleave', { bubbles: true })
    Object.defineProperty(inside, 'relatedTarget', { value: drop.firstChild })
    fireEvent(drop, inside)
    expect(drop.dataset.over).toBe('true')
    fireEvent.paste(document.body, { clipboardData: { files: [] } })
    fireEvent.paste(document.body)
    container.hidden = true
    fireEvent.paste(document.body, { clipboardData: { files: [picked] } })
    expect(onAdd).not.toHaveBeenCalled()
  })

  it('shows progress with a Cancel, and a failure with another try', () => {
    const { onRemove, onRetry } = show({
      items: [file({ status: 'uploading', progress: 30, src: undefined })],
    })
    expect(screen.getByRole('progressbar', { name: 'Uploading a.png' })).toHaveProperty('value', 30)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel upload of a.png' }))
    expect(onRemove).toHaveBeenCalledWith('1')
    cleanup()
    const failed = show({ items: [file({ status: 'error', error: 'Too large.' })] })
    expect(screen.getByRole('alert').textContent).toBe('Too large.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(failed.onRetry).toHaveBeenCalledWith('1')
    expect(onRetry).not.toHaveBeenCalled()
  })

  it('stops a move past either end', () => {
    const { onMove } = show({ items: [file(), file({ id: '2', name: 'b.png' })] })
    const up = screen.getByRole('button', { name: 'Move a.png up' })
    expect(up.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(up)
    fireEvent.click(screen.getByRole('button', { name: 'Move b.png down' }))
    expect(onMove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Move b.png up' }))
    expect(onMove).toHaveBeenCalledWith('2', -1)
  })

  it('previews a local file, and lets its address go', () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:one')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const view = show({ items: [file({ src: undefined, file: picked })] })
    expect(screen.getByRole('img', { name: 'a.png' }).getAttribute('src')).toBe('blob:one')
    view.unmount()
    expect(create).toHaveBeenCalledWith(picked)
    expect(revoke).toHaveBeenCalledWith('blob:one')
  })

  it('says why files were turned down, and what the post was refused for', () => {
    show({ rejected: ['c.svg: no.'], error: 'Add an image or a video.' })
    expect(screen.getAllByRole('alert').map((each) => each.textContent)).toEqual([
      'c.svg: no.',
      'Add an image or a video.',
    ])
  })

  const video = file({ name: 'v.mp4', kind: 'video', src: '/v.mp4' })

  it.each([
    [{ status: 'making' as const }, /Taking a poster/, false],
    [{ status: 'uploading' as const, src: '/p.jpg' }, /Uploading the poster/, false],
    [{ status: 'done' as const, src: '/p.jpg' }, /Poster ready/, true],
    [{ status: 'needed' as const }, /Couldn't take a poster/, true],
    [{ status: 'error' as const, error: 'Upload failed.' }, /Upload failed/, true],
  ])("shows a video's poster %o", (poster, words, choosable) => {
    show({ items: [video], poster })
    expect(screen.getByText(words)).toBeTruthy()
    const button = screen.queryByRole('button', { name: /poster/i })
    expect(button !== null).toBe(choosable)
  })

  it('takes a poster picture', () => {
    const { onPoster } = show({ items: [video], poster: { status: 'needed' } })
    const chooser = screen.getByLabelText('Add poster picture', { selector: 'input' })
    fireEvent.change(chooser, { target: { files: [] } })
    fireEvent.change(chooser, { target: { files: [picked] } })
    expect(onPoster).toHaveBeenCalledExactlyOnceWith(picked)
  })
})

describe('focus when a file button goes', () => {
  const two = [file(), file({ id: '2', name: 'b.png' })]
  const calls = () => ({
    onAdd: vi.fn(),
    onCaption: vi.fn(),
    onMove: vi.fn(),
    onPoster: vi.fn(),
    onRemove: vi.fn(),
    onRetry: vi.fn(),
  })
  const picker = (items: PickedFile[]) => (
    <MediaPicker accept="image/png" items={items} {...calls()} />
  )
  const button = (name: string) => screen.getByRole('button', { name })

  it("goes to the next file's Remove, then to Add when there is none", () => {
    const view = render(picker(two))
    fireEvent.click(button('Remove a.png'))
    view.rerender(picker([two[1]!]))
    expect(document.activeElement).toBe(button('Remove b.png'))
    fireEvent.click(button('Remove b.png'))
    view.rerender(picker([]))
    expect(document.activeElement).toBe(button('Add images or video'))
  })

  it("goes to the row's Cancel after Try again", () => {
    const failed = file({ status: 'error', error: 'No.' })
    const view = render(picker([failed]))
    fireEvent.click(button('Try again'))
    view.rerender(picker([file({ status: 'uploading' })]))
    expect(document.activeElement).toBe(button('Cancel upload of a.png'))
  })
})
