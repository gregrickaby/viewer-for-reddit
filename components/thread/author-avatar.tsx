import { Suspense } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import type { Avatars } from '@/lib/reddit/avatars'
import type { AvatarView } from '@/lib/view-models'

interface Props {
  avatars: Avatars
  /** The author's account, `t2_…`. */
  id: string
  blurNsfw?: boolean
}

function Picture({ avatar, blurNsfw }: { avatar: AvatarView | null; blurNsfw: boolean }) {
  return <Avatar blurred={blurNsfw && avatar?.nsfw} size={32} src={avatar?.src} />
}

async function Arriving({
  avatar,
  blurNsfw,
}: {
  avatar: Promise<AvatarView | null>
  blurNsfw: boolean
}) {
  return <Picture avatar={await avatar} blurNsfw={blurNsfw} />
}

/**
 * A comment author's picture. While it is being read, the generic icon holds its place at the
 * same size, so the comment shows at once and nothing moves when the picture comes.
 */
export function AuthorAvatar({ avatars, id, blurNsfw = true }: Props) {
  const found = avatars(id)
  if (!(found instanceof Promise)) return <Picture avatar={found} blurNsfw={blurNsfw} />
  return (
    <Suspense fallback={<Avatar size={32} />}>
      <Arriving avatar={found} blurNsfw={blurNsfw} />
    </Suspense>
  )
}
