import { ProfileHeader } from '@/components/design/people/profile-header'

/** The top of a profile Reddit has suspended: the name and why there is nothing under it. */
export function SuspendedProfile({ name }: { name: string }) {
  return (
    <ProfileHeader avatar={null} name={name} note="This account has been suspended by Reddit." />
  )
}
