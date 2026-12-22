import {
  useState,
  useSyncExternalStore,
  type FormEventHandler,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react'

import { Button } from '@/components/design/ui/button'
import { TextField } from '@/components/design/ui/text-field'
import { TITLE_MAX, type PostField, type PostKind, type PostValues } from '@/lib/post-form'

import styles from './post-composer.module.css'

interface PostComposerProps {
  /** The form's action: a Server Action from `useActionState`, or an address. */
  action: string | ((formData: FormData) => void)
  /** Runs when the form is submitted. */
  onSubmit?: FormEventHandler<HTMLFormElement>
  /** The form element. */
  ref?: Ref<HTMLFormElement>
  /** The community button, above the fields. */
  picker: ReactNode
  /** The community's name, or empty while none is picked. */
  sr: string
  /** What the community takes. */
  links?: boolean
  /** Whether body text is optional, required, or not taken. */
  body?: 'optional' | 'required' | 'none'
  /** Offers the Spoiler tag. */
  spoilers?: boolean
  /** Marks NSFW from the start, for a community that is all NSFW. */
  nsfw?: boolean
  /** What was typed before a refusal. */
  values?: PostValues
  /** A refusal, at its field, or under the form when it has none. */
  error?: { message: string; field: PostField | null }
  /** The post is on its way. */
  pending?: boolean
  /** The flair picker, beside the tags. */
  flair?: ReactNode
  /**
   * The image and video area. With it the form has Text, Images & Video and Link tabs, once
   * script runs.
   */
  media?: ReactNode
  /** The tab it opens on. */
  initialTab?: PostKind
  /** A tab was picked. */
  onTab?: (tab: PostKind) => void
}

const TAB_LABELS: Record<PostKind, string> = {
  text: 'Text',
  media: 'Images & Video',
  link: 'Link',
}

const FIELD_TABS: Partial<Record<PostField, PostKind>> = {
  text: 'text',
  url: 'link',
  media: 'media',
}

/** Nothing changes after hydration, so there is nothing to subscribe to. */
function subscribe() {
  return () => {}
}

/** Arrow keys, Home and End move along the tabs and pick what they reach. */
function moveTab(event: KeyboardEvent<HTMLDivElement>) {
  const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  const from = tabs.indexOf(event.target as HTMLButtonElement)
  const to = {
    ArrowLeft: from - 1,
    ArrowRight: from + 1,
    Home: 0,
    End: tabs.length - 1,
  }[event.key]
  if (to === undefined || from < 0) return
  event.preventDefault()
  const tab = tabs[(to + tabs.length) % tabs.length]
  tab?.focus()
  tab?.click()
}

function Tag({
  about,
  checked,
  label,
  name,
}: Record<'about' | 'label' | 'name', string> & { checked: boolean }) {
  return (
    <label className={styles.tag}>
      <span>
        {label}
        <span className={styles.about}>{about}</span>
      </span>
      <input defaultChecked={checked} name={name} type="checkbox" />
    </label>
  )
}

/**
 * The create-post form, laid out as reddit.com's: the community, the title, the NSFW and spoiler
 * tags and flair, then a link and the body text, on tabs with images and video when the form takes
 * files. It is a native form, so it posts before the app's scripts load, and it only
 * displays: the page decides what a submit does. A community that takes no links or no text shows
 * no field for it.
 *
 * @summary the form for a new post
 */
export function PostComposer({
  action,
  body = 'optional',
  error,
  flair,
  initialTab,
  links = true,
  media,
  nsfw = false,
  onSubmit,
  onTab,
  pending = false,
  picker,
  ref,
  spoilers = true,
  sr,
  values,
}: PostComposerProps) {
  const at = (field: PostField) => (error?.field === field ? error.message : undefined)
  // False on the server and before the scripts load, where every field shows.
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  const tabbed = hydrated && Boolean(media)
  const tabs = (['text', 'media', 'link'] as const).filter(
    (tab) => (tab !== 'text' || body !== 'none') && (tab !== 'link' || links),
  )
  const [picked, setPicked] = useState(initialTab ?? values?.kind)
  // The caller can move it, such as to the tab of files brought from another form.
  const [opened, setOpened] = useState(initialTab)
  if (initialTab !== opened) {
    setOpened(initialTab)
    if (initialTab) setPicked(initialTab)
  }
  // A refusal opens the tab its field is on.
  const [seen, setSeen] = useState<typeof error>()
  if (error !== seen) {
    setSeen(error)
    const to = error?.field ? FIELD_TABS[error.field] : undefined
    if (to) setPicked(to)
  }
  const current = picked && tabs.includes(picked) ? picked : tabs[0]!
  const shows = (tab: PostKind) => !tabbed || current === tab
  const panel = (tab: PostKind) =>
    tabbed
      ? {
          'aria-labelledby': `post-tab-${tab}`,
          hidden: current !== tab,
          id: `post-panel-${tab}`,
          role: 'tabpanel',
        }
      : {}
  return (
    <div className={styles.composer}>
      {picker}
      {at('sr') ? (
        <p className={styles.error} role="alert">
          {at('sr')}
        </p>
      ) : null}
      <form
        action={action}
        aria-busy={pending || undefined}
        aria-label="Create post"
        className={styles.form}
        onSubmit={onSubmit}
        ref={ref}
      >
        <input name="sr" type="hidden" value={sr} />
        {tabbed ? (
          <>
            <input name="kind" type="hidden" value={current} />
            <div
              aria-label="Post type"
              className={styles.tabs}
              onKeyDown={moveTab}
              role="tablist"
              tabIndex={-1}
            >
              {tabs.map((tab) => (
                <button
                  aria-controls={`post-panel-${tab}`}
                  aria-selected={tab === current}
                  className={styles.tab}
                  id={`post-tab-${tab}`}
                  key={tab}
                  onClick={() => {
                    setPicked(tab)
                    onTab?.(tab)
                  }}
                  role="tab"
                  tabIndex={tab === current ? 0 : -1}
                  type="button"
                >
                  {TAB_LABELS[tab]}
                </button>
              ))}
            </div>
          </>
        ) : null}
        <TextField
          defaultValue={values?.title}
          error={at('title')}
          label="Title"
          maxLength={TITLE_MAX}
          multiline
          name="title"
          required
          rows={1}
        />
        <div className={styles.extras}>
          <details className={styles.tags} open={values?.nsfw || values?.spoiler || undefined}>
            <summary className={styles.summary}>Add tags</summary>
            <Tag
              about="Contains mature or adult content"
              checked={values?.nsfw ?? nsfw}
              label="Not Safe For Work (NSFW)"
              name="nsfw"
            />
            {spoilers ? (
              <Tag
                about="May ruin a surprise"
                checked={values?.spoiler ?? false}
                label="Spoiler"
                name="spoiler"
              />
            ) : null}
          </details>
          {flair}
        </div>
        {tabbed && tabs.includes('media') ? <div {...panel('media')}>{media}</div> : null}
        {links ? (
          <div {...panel('link')}>
            <TextField
              defaultValue={values?.url}
              error={at('url')}
              label="Link URL"
              name="url"
              required={tabbed ? shows('link') : body === 'none'}
              // A hidden field's refusal can't be shown, and would cancel the post in silence.
              type={shows('link') ? 'url' : 'text'}
            />
          </div>
        ) : null}
        {body !== 'none' ? (
          <div {...panel('text')}>
            <TextField
              defaultValue={values?.text}
              error={at('text')}
              label={body === 'required' ? 'Body text' : 'Body text (optional)'}
              multiline
              name="text"
              required={body === 'required' && shows('text') && (tabbed || !links)}
              rows={5}
            />
          </div>
        ) : null}
        {error && error.field === null ? (
          <p className={styles.error} role="alert">
            {error.message}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button aria-disabled={pending || undefined} type="submit">
            {pending ? 'Posting…' : 'Post'}
          </Button>
        </div>
      </form>
    </div>
  )
}
