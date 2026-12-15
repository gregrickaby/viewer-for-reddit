import { HoverCard } from '@/components/islands/hover-card'
import { getSettings } from '@/lib/settings'

/**
 * Mounts the hover card island. Cards are rendered with the reader's blur setting,
 * so a change to it starts the island over instead of showing cards drawn the old way.
 */
export async function HoverCardRoot() {
  const { blurNsfw } = await getSettings()
  return <HoverCard key={String(blurNsfw)} />
}
