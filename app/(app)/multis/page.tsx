import type { Metadata } from 'next'
import { Suspense } from 'react'

import { createMultiForm } from '@/app/actions/multis'
import { ButtonLink } from '@/components/design/button'
import { EmptyState } from '@/components/design/empty-state'
import { ListRow, ListRows } from '@/components/design/list-row'
import { ListRowSkeleton } from '@/components/design/list-row-skeleton'
import { SettingsSection } from '@/components/design/settings-section'
import { TextField } from '@/components/design/text-field'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-feed'
import styles from '@/components/feed/listing-feed.module.css'
import { ActionForm } from '@/components/islands/action-form'
import { DesignPendingButton } from '@/components/islands/design-pending-button'
import { FeedError } from '@/components/islands/feed-error'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis } from '@/lib/reddit/reads'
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
  return `${count} ${count === 1 ? 'community' : 'communities'} · ${VISIBILITY[multi.visibility]}`
}

async function MultiList() {
  let all: MultiView[]
  try {
    all = await getMyMultis()
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  if (all.length === 0) {
    return (
      <EmptyState title="No custom feeds yet">
        A custom feed combines several communities into one feed. Create one below.
      </EmptyState>
    )
  }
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
      <div className={styles.page}>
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

        <SettingsSection title="New custom feed">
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
              <DesignPendingButton>Create</DesignPendingButton>
            </div>
          </ActionForm>
        </SettingsSection>
      </div>
    </PageTransition>
  )
}
