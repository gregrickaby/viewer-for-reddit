import type { Metadata } from 'next'
import { Suspense } from 'react'

import { createMultiForm } from '@/app/actions/multis'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'
import { TextField } from '@/components/design/ui/text-field'
import styles from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { readFailure } from '@/components/feed/read-failure'
import { ActionForm } from '@/components/islands/action-form'
import { FeedError } from '@/components/islands/feed-error'
import { PendingButton } from '@/components/islands/pending-button'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { memberKinds } from '@/lib/reddit/names'
import { getMyMultis } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import type { MultiView } from '@/lib/view-models'

import multis from './multis.module.css'

export const metadata: Metadata = { title: 'Custom feeds' }

const VISIBILITY: Record<MultiView['visibility'], string> = {
  private: 'Private',
  public: 'Public',
  hidden: 'Hidden',
}

function details(multi: MultiView): string {
  const count = multi.subreddits.length
  const kinds = memberKinds(multi.subreddits)
  const one = { communities: 'community', people: 'person' } as Partial<
    Record<typeof kinds, string>
  >
  return `${count} ${count === 1 ? (one[kinds] ?? kinds) : kinds} · ${VISIBILITY[multi.visibility]}`
}

async function MultiList() {
  let all: MultiView[]
  try {
    all = await getMyMultis()
  } catch (error) {
    return readFailure(error)
  }
  if (all.length === 0) {
    return (
      <EmptyState title="No custom feeds yet">
        A custom feed combines several communities into one feed. Create one below.
      </EmptyState>
    )
  }
  const blurNsfw = all.some((multi) => multi.nsfw) && (await getSettings()).blurNsfw
  return (
    <ListRows>
      {all.map((multi) => (
        <ListRow
          actions={
            multi.canEdit ? (
              <ButtonLink href={`/multis/${multi.name}`} variant="secondary">
                Edit
              </ButtonLink>
            ) : undefined
          }
          blurred={blurNsfw && multi.nsfw}
          details={details(multi)}
          href={multi.href}
          key={`${multi.owner}/${multi.name}`}
          name={multi.displayName}
          src={multi.icon}
        />
      ))}
    </ListRows>
  )
}

export default function MultisPage() {
  return (
    <PageTransition>
      <div className={`${styles.page} ${multis.headings}`}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Custom feeds" />
        <FeedError title="Couldn't load your custom feeds">
          <Suspense
            fallback={
              <SkeletonExit>
                <ListRowSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <MultiList />
            </Reveal>
          </Suspense>
        </FeedError>

        <SettingsSection id="new-feed" title="New custom feed">
          <ActionForm action={createMultiForm} className={multis.form}>
            <TextField label="Name" maxLength={50} name="displayName" required />
            <TextField
              label="Description (optional)"
              maxLength={500}
              multiline
              name="description"
              rows={2}
            />
            <div>
              <PendingButton>Create</PendingButton>
            </div>
          </ActionForm>
        </SettingsSection>
      </div>
    </PageTransition>
  )
}
