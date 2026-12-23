import { ReaderWatch } from '@/components/islands/reader-watch'
import { getUsername } from '@/lib/auth/session'
import { requestTime } from '@/lib/request-time'

/** For the signed-in shell. A page shown there without a session says nothing about the reader. */
export async function ShellReader() {
  const username = await getUsername()
  return username ? <ReaderWatch at={await requestTime()} reader={username} /> : null
}

/** For the landing page, where no session means signed out. */
export async function LandingReader() {
  const username = await getUsername()
  return <ReaderWatch at={await requestTime()} reader={username ?? ''} />
}
