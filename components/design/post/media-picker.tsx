'use client'

import { useEffect, useRef, useState, type DragEvent } from 'react'

import { Button } from '@/components/design/ui/button'
import { Icon } from '@/components/design/ui/icon'
import { TextField } from '@/components/design/ui/text-field'
import { CAPTION_MAX } from '@/lib/post-form'

import styles from './media-picker.module.css'

/** One chosen file. */
export interface PickedFile {
  id: string
  name: string
  kind: 'image' | 'video'
  status: 'uploading' | 'done' | 'error'
  /** From 0 to 100. */
  progress: number
  caption: string
  /** The file itself, previewed from the reader's device. */
  file?: Blob
  /** An address to preview instead of `file`. */
  src?: string
  /** Why this file didn't upload. */
  error?: string
}

/** A video's poster picture. `needed` asks the reader for one. */
interface PickedPoster {
  status: 'making' | 'uploading' | 'done' | 'needed' | 'error'
  file?: Blob
  src?: string
  error?: string
}

interface MediaPickerProps {
  /** The chosen files, in the order they are posted. */
  items: PickedFile[]
  /** A video's poster picture and how far it has got. */
  poster?: PickedPoster | null
  /** The file types to offer, as the `accept` of a file input. */
  accept: string
  /** Whether more than one file can be picked. */
  multiple?: boolean
  /** Why files that were just offered weren't taken. */
  rejected?: string[]
  /** A refusal of the post that is about its files. */
  error?: string
  /** The last change, read out by a screen reader. */
  announcement?: string
  /** Files were chosen or dropped. */
  onAdd: (files: File[]) => void
  /** A file was removed. */
  onRemove: (id: string) => void
  /** A file was moved one place earlier (-1) or later (1). */
  onMove: (id: string, by: -1 | 1) => void
  /** A file's caption was typed. */
  onCaption: (id: string, caption: string) => void
  /** Retry was pressed for a file whose upload failed. */
  onRetry: (id: string) => void
  /** A poster picture was chosen for the video. */
  onPoster: (file: File) => void
}

/** A preview from the reader's own device. The object URL is let go when it leaves the screen. */
function Preview({ kind, name, src, file }: Pick<PickedFile, 'kind' | 'name' | 'src' | 'file'>) {
  // Set on the element itself, so there is an address only while it is on screen.
  function show(element: HTMLImageElement | HTMLVideoElement | null) {
    if (!element || !file) return
    const url = URL.createObjectURL(file)
    element.src = url
    return () => URL.revokeObjectURL(url)
  }
  return kind === 'video' ? (
    <video
      aria-label={name}
      className={styles.preview}
      muted
      playsInline
      preload="metadata"
      ref={show}
      src={file ? undefined : src}
    />
  ) : (
    // A local file or a sample: there is nothing for the image optimizer to fetch.
    // oxlint-disable-next-line next/no-img-element
    <img alt={name} className={styles.preview} ref={show} src={file ? undefined : src} />
  )
}

/** A button that opens the file picker. The input has no name, so the form never sends it. */
function Choose({
  accept,
  label,
  multiple,
  onPick,
}: {
  accept: string
  label: string
  multiple?: boolean
  onPick: (files: File[]) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button onClick={() => input.current?.click()} size="sm" variant="secondary">
        <Icon name="add-circle" size={16} />
        {label}
      </Button>
      <input
        accept={accept}
        aria-label={label}
        hidden
        multiple={multiple}
        onChange={(event) => {
          onPick([...(event.target.files ?? [])])
          // The same file can be picked again after it is removed.
          event.target.value = ''
        }}
        ref={input}
        type="file"
      />
    </>
  )
}

/**
 * The pictures or the video of a new post: a drop area that also takes a pick or a paste, then
 * each file with its preview, upload progress and remove button. Two or more pictures make a
 * gallery, with a caption each and buttons to reorder them. A video that gives no frame asks for
 * a poster picture. It only displays: the caller owns the files and the upload.
 *
 * @summary the image and video area of the create-post form
 */
export function MediaPicker({
  accept,
  announcement,
  error,
  items,
  multiple = true,
  onAdd,
  onCaption,
  onMove,
  onPoster,
  onRemove,
  onRetry,
  poster,
  rejected = [],
}: MediaPickerProps) {
  const root = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  const moved = useRef<{ id: string; by: -1 | 1 } | null>(null)
  /** Where focus goes once a pressed button has left: a row's last button, or the add button. */
  const next = useRef<{ row: string | null } | null>(null)

  useEffect(() => {
    // A paste anywhere on the page, while this area is on screen. Pasted text is left alone.
    function paste(event: ClipboardEvent) {
      const files = [...(event.clipboardData?.files ?? [])]
      if (!files.length || root.current?.closest('[hidden]')) return
      event.preventDefault()
      onAdd(files)
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  }, [onAdd])

  useEffect(() => {
    if (!next.current) return
    const { row } = next.current
    next.current = null
    const to = row
      ? root.current?.querySelector<HTMLElement>(`[data-remove="${row}"]`)
      : root.current?.querySelector<HTMLElement>('button')
    to?.focus()
  }, [items])

  // Reordering moves the row in the page, which can drop focus. It goes back to the button used.
  useEffect(() => {
    if (!moved.current) return
    const { id, by } = moved.current
    moved.current = null
    root.current?.querySelector<HTMLElement>(`[data-move="${id}:${by}"]`)?.focus()
  }, [items])

  function drag(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setOver(true)
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    onAdd([...event.dataTransfer.files])
  }

  const gallery = items.length > 1
  const video = items.some((item) => item.kind === 'video')

  return (
    <div className={styles.picker} data-field="media" ref={root}>
      {/* The drop area is extra: the button inside it does the same from the keyboard. */}
      <div
        className={styles.drop}
        data-over={over || undefined}
        onDragEnter={drag}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
        }}
        onDragOver={drag}
        onDrop={drop}
      >
        <p className={styles.words}>Drag, drop or paste images or a video here</p>
        <Choose accept={accept} label="Add images or video" multiple={multiple} onPick={onAdd} />
      </div>

      <p className="visually-hidden" role="status">
        {announcement}
      </p>
      {rejected.length ? (
        <div className={styles.errors} role="alert">
          {rejected.map((reason, index) => (
            // The same file can be turned down twice for one reason.
            // oxlint-disable-next-line react/no-array-index-key
            <p className={styles.reason} key={`${index}-${reason}`}>
              {reason}
            </p>
          ))}
        </div>
      ) : null}
      {error ? (
        <p className={styles.errors} role="alert">
          {error}
        </p>
      ) : null}

      {items.length ? (
        <ol
          aria-label={gallery ? 'Gallery images' : 'Chosen file'}
          className={styles.items}
          // A reload would lose these, so the app updater waits.
          data-chosen-files=""
        >
          {items.map((item, index) => (
            <li className={styles.item} key={item.id}>
              <Preview file={item.file} kind={item.kind} name={item.name} src={item.src} />
              <div className={styles.about}>
                <span className={styles.name}>{item.name}</span>
                {item.status === 'uploading' ? (
                  <progress
                    aria-label={`Uploading ${item.name}`}
                    className={styles.progress}
                    max={100}
                    value={item.progress}
                  />
                ) : null}
                {item.status === 'error' ? (
                  <p className={styles.errors} role="alert">
                    {item.error}
                  </p>
                ) : null}
                {gallery ? (
                  <TextField
                    defaultValue={item.caption}
                    label={`Caption for image ${index + 1}`}
                    maxLength={CAPTION_MAX}
                    onChange={(event) => onCaption(item.id, event.currentTarget.value)}
                    // Enter in a caption must not publish the post.
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                      }
                    }}
                  />
                ) : null}
                <div className={styles.buttons}>
                  {gallery ? (
                    <>
                      {([-1, 1] as const).map((by) => {
                        const end = by === -1 ? index === 0 : index === items.length - 1
                        return (
                          <button
                            aria-disabled={end || undefined}
                            aria-label={`Move ${item.name} ${by === -1 ? 'up' : 'down'}`}
                            className={`${styles.icon} ${by === -1 ? styles.up : ''}`}
                            data-move={`${item.id}:${by}`}
                            key={by}
                            onClick={() => {
                              if (end) return
                              moved.current = { id: item.id, by }
                              onMove(item.id, by)
                            }}
                            type="button"
                          >
                            <Icon name="chevron-down" size={16} />
                          </button>
                        )
                      })}
                    </>
                  ) : null}
                  {item.status === 'error' ? (
                    <Button
                      onClick={() => {
                        next.current = { row: item.id }
                        onRetry(item.id)
                      }}
                      size="sm"
                      variant="secondary"
                    >
                      Try again
                    </Button>
                  ) : null}
                  <Button
                    aria-label={
                      item.status === 'uploading'
                        ? `Cancel upload of ${item.name}`
                        : `Remove ${item.name}`
                    }
                    data-remove={item.id}
                    onClick={() => {
                      next.current = { row: items[index + 1]?.id ?? null }
                      onRemove(item.id)
                    }}
                    size="sm"
                    variant="secondary"
                  >
                    {item.status === 'uploading' ? 'Cancel' : 'Remove'}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {video && poster ? (
        <div className={styles.poster}>
          {poster.file || poster.src ? (
            <Preview file={poster.file} kind="image" name="Video poster" src={poster.src} />
          ) : null}
          <p className={styles.words} role="status">
            {poster.status === 'making' ? 'Taking a poster from the video…' : null}
            {poster.status === 'uploading' ? 'Uploading the poster…' : null}
            {poster.status === 'done' ? 'Poster ready.' : null}
            {poster.status === 'needed' || poster.status === 'error'
              ? (poster.error ?? "Couldn't take a poster from this video. Add a poster picture.")
              : null}
          </p>
          {poster.status !== 'making' && poster.status !== 'uploading' ? (
            <Choose
              accept="image/png,image/jpeg,image/gif,image/webp"
              label={poster.status === 'done' ? 'Change poster' : 'Add poster picture'}
              onPick={([file]) => file && onPoster(file)}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
