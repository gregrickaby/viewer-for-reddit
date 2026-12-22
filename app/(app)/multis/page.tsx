import type { Metadata } from 'next'
import { Suspense } from 'react'

import { createMultiForm } from '@/app/actions/multis'
import { SettingsSection } from '@/components/design/settings/settings-section'
import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'
import { TextField } from '@/components/design/ui/text-field'
import styles from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { ActionForm } from '@/components/islands/action-form'
import { FeedError } from '@/components/islands/feed-error'
import { PendingButton } from '@/components/islands/pending-button'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { MultiList } from '@/components/multi/multi-list'

import multis from './multis.module.css'

export const metadata: Metadata = { title: 'Custom feeds' }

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
