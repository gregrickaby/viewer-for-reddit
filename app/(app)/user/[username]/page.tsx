import type { Metadata } from 'next'
import { Suspense } from 'react'

import { SectionError } from '@/components/islands/section-error'
import { PageTransition, Reveal } from '@/components/motion/transitions'
import styles from '@/components/profile/profile-page.module.css'
import {
  ProfileAboutFallback,
  ProfileAboutSection,
  ProfileBackLink,
  ProfileBodyFallback,
  ProfileBodySection,
  ProfileTopFallback,
  ProfileTopSection,
  readProfile,
} from '@/components/profile/profile-sections'

type Props = PageProps<'/user/[username]'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params
  return { title: `u/${username}` }
}

/**
 * The header and the About panel read the profile once between them. Each section streams in
 * behind its own boundary, so a slow or failing read of one doesn't hold the rest.
 */
export default function ProfilePage({ params, searchParams }: Props) {
  const read = readProfile(params)
  return (
    <PageTransition>
      <div className={styles.page}>
        <div className={styles.top}>
          <ProfileBackLink />
          <SectionError title="Couldn't load this profile">
            <Suspense fallback={<ProfileTopFallback />}>
              <Reveal>
                <ProfileTopSection params={params} read={read} />
              </Reveal>
            </Suspense>
          </SectionError>
        </div>
        <div className={styles.about}>
          <Suspense fallback={<ProfileAboutFallback />}>
            <ProfileAboutSection read={read} />
          </Suspense>
        </div>
        <div className={styles.body}>
          <SectionError title="Couldn't load posts and comments">
            <Suspense fallback={<ProfileBodyFallback />}>
              <Reveal>
                <ProfileBodySection params={params} read={read} searchParams={searchParams} />
              </Reveal>
            </Suspense>
          </SectionError>
        </div>
      </div>
    </PageTransition>
  )
}
