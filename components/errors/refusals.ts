import type { IconName } from '@/components/design/ui/icon'
import type { ForbiddenReason } from '@/lib/reddit/errors'

/** The word and icon under a refused community's name. An unknown refusal has none. */
export const REFUSALS: Record<ForbiddenReason, { icon: IconName; label: string } | undefined> = {
  private: { icon: 'lock', label: 'Private' },
  banned: { icon: 'subtract-circle', label: 'Banned' },
  quarantined: { icon: 'alert', label: 'Quarantined' },
  gold_only: { icon: 'lock', label: 'Premium only' },
  unknown: undefined,
}
