import type { Metadata } from 'next'

import { signOut } from '@/app/actions/auth'
import { SignOutScreen } from '@/components/site/sign-out-screen'

export const metadata: Metadata = { title: 'Sign out', robots: { index: false, follow: false } }

export default function SignOutPage() {
  return <SignOutScreen action={signOut} />
}
