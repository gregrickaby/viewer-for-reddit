import type { Metadata } from 'next'
import { Suspense, useId, ViewTransition } from 'react'

import multis from '@/app/(app)/multis/multis.module.css'
import { addToMultiForm, deleteMultiForm, updateMultiForm } from '@/app/actions/multis'
import { Button, ButtonLink } from '@/components/design/button'
import { Choice } from '@/components/design/choice'
import { ConfirmPanel } from '@/components/design/confirm-panel'
import { EmptyState } from '@/components/design/empty-state'
import { ListRow, ListRows } from '@/components/design/list-row'
import { ListRowSkeleton } from '@/components/design/list-row-skeleton'
import { SettingsSection } from '@/components/design/settings-section'
import { TextField } from '@/components/design/text-field'
import styles from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { readFailure } from '@/components/feed/read-failure'
import { ActionForm } from '@/components/islands/action-form'
import { DesignPendingButton } from '@/components/islands/design-pending-button'
import { FeedError } from '@/components/islands/feed-error'
import { FeedMemberButton } from '@/components/islands/feed-member-toggle'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { RedditForbiddenError } from '@/lib/reddit/errors'
import { getMulti } from '@/lib/reddit/multis'
import { memberDisplay } from '@/lib/reddit/names'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getMySubscriptions } from '@/lib/reddit/reads'
import type { MultiView, SubredditView } from '@/lib/view-models'

type Props = PageProps<'/multis/[multi]'>

/** How many subscribed communities to suggest. */
const SUGGESTIONS = 20
/** Room for the longest form: `/user/` plus a 20-character username plus `/`. */
const MEMBER_INPUT_LENGTH = 27
const LIST_ENTER = { 'list-change': 'fade-in', default: 'none' }
const LIST_EXIT = { 'list-change': 'fade-out', default: 'none' }

const VISIBILITY_CHOICES = [
  { value: 'private', label: 'Only me' },
  { value: 'public', label: 'Anyone' },
  { value: 'hidden', label: 'Anyone with the link' },
] as const

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { multi } = await params
  return { title: `Edit m/${multi}` }
}

async function Editor({ params }: Pick<Props, 'params'>) {
  const { multi: name } = await params
  let multi: MultiView
  try {
    multi = await getMulti(name)
  } catch (error) {
    if (!(error instanceof RedditForbiddenError)) return readFailure(error)
    return (
      <EmptyState title="Reddit won't let you edit this custom feed">
        Only the person who made a custom feed can change it.
      </EmptyState>
    )
  }
  const subscriptions = await optionalRead<SubredditView[]>(
    'multi-subscriptions',
    getMySubscriptions,
    [],
  )
  const members = new Set(multi.subreddits.map((subreddit) => subreddit.toLowerCase()))
  const suggestions = subscriptions
    .filter((entry) => entry.kind === 'community' && !members.has(entry.name.toLowerCase()))
    .slice(0, SUGGESTIONS)

  return (
    <>
      <ListingBackLink href="/multis">Custom feeds</ListingBackLink>
      <ListingTitle title={multi.displayName} />
      <div className={multis.links}>
        <ButtonLink href={multi.href} variant="secondary">
          View feed
        </ButtonLink>
      </div>

      <SettingsSection title="Details">
        <ActionForm action={updateMultiForm} className={multis.form} success="Saved.">
          <input name="name" type="hidden" value={multi.name} />
          <TextField
            defaultValue={multi.displayName}
            label="Name"
            maxLength={50}
            name="displayName"
            required
          />
          <TextField
            defaultValue={multi.descriptionMd}
            label="Description"
            maxLength={500}
            multiline
            name="description"
            rows={3}
          />
          <fieldset className={multis.choices}>
            <legend>Who can see it</legend>
            {VISIBILITY_CHOICES.map(({ value, label }) => (
              <Choice
                defaultChecked={multi.visibility === value}
                key={value}
                label={label}
                name="visibility"
                value={value}
              />
            ))}
          </fieldset>
          <div>
            <DesignPendingButton>Save</DesignPendingButton>
          </div>
        </ActionForm>
      </SettingsSection>

      <SettingsSection title={`Communities (${multi.subreddits.length})`}>
        <ActionForm action={addToMultiForm} className={multis.inline}>
          <input name="multi" type="hidden" value={multi.name} />
          <TextField
            hint="Like r/pics or u/spez"
            label="Add a community or person"
            maxLength={MEMBER_INPUT_LENGTH}
            name="subreddit"
            required
          />
          <DesignPendingButton>Add</DesignPendingButton>
        </ActionForm>
        {multi.subreddits.length > 0 ? (
          <ListRows>
            {multi.subreddits.map((subreddit) => {
              const { label, href } = memberDisplay(subreddit)
              return (
                <ViewTransition
                  default="none"
                  enter={LIST_ENTER}
                  exit={LIST_EXIT}
                  key={subreddit.toLowerCase()}
                >
                  <ListRow
                    actions={
                      <FeedMemberButton
                        label={multi.displayName}
                        member
                        memberLabel={label}
                        multi={multi.name}
                        subreddit={subreddit}
                      />
                    }
                    community={label.startsWith('r/')}
                    href={href}
                    name={label}
                  />
                </ViewTransition>
              )
            })}
          </ListRows>
        ) : (
          <p className={multis.help}>
            No communities yet. Add one above or pick from your subscriptions below.
          </p>
        )}
      </SettingsSection>

      {suggestions.length > 0 ? (
        <SettingsSection title="From your subscriptions">
          <ListRows>
            {suggestions.map((entry) => (
              <ViewTransition
                default="none"
                enter={LIST_ENTER}
                exit={LIST_EXIT}
                key={entry.fullname}
              >
                <ListRow
                  actions={
                    <FeedMemberButton
                      label={multi.displayName}
                      member={false}
                      multi={multi.name}
                      subreddit={entry.name}
                    />
                  }
                  community
                  href={entry.href}
                  name={`r/${entry.name}`}
                  src={entry.icon}
                />
              </ViewTransition>
            ))}
          </ListRows>
        </SettingsSection>
      ) : null}

      <DangerZone multi={multi} />
    </>
  )
}

/** Deleting asks first, in a native popover; it works without JavaScript. */
function DangerZone({ multi }: { multi: MultiView }) {
  const id = useId()
  return (
    <SettingsSection title="Delete custom feed">
      <p className={multis.help}>Deleting removes the custom feed, not the communities in it.</p>
      <div className={multis.links}>
        <Button popoverTarget={id} variant="secondary">
          Delete {multi.displayName}…
        </Button>
      </div>
      <ConfirmPanel
        body="This can't be undone."
        confirm={
          <ActionForm action={deleteMultiForm}>
            <input name="name" type="hidden" value={multi.name} />
            <DesignPendingButton>Delete</DesignPendingButton>
          </ActionForm>
        }
        id={id}
        title={`Delete ${multi.displayName}?`}
      />
    </SettingsSection>
  )
}

function EditorSkeleton() {
  return (
    <>
      <div aria-hidden="true" className={styles.heading}>
        <span className={`skeleton ${styles.titleSkeleton}`} />
      </div>
      <ListRowSkeleton count={4} />
    </>
  )
}

export default function EditMultiPage({ params }: Props) {
  return (
    <PageTransition>
      <div className={`${styles.page} ${multis.headings}`}>
        <FeedError title="Couldn't load this custom feed">
          <Suspense
            fallback={
              <SkeletonExit>
                <EditorSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <Editor params={params} />
            </Reveal>
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
