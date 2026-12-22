/* A made-up community's sidebar, for the page stories. */
import { CommunitySidebar } from '@/components/design/community/community-sidebar'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import type { SafeHtml } from '@/lib/view-models'

export function SidebarSample({ name }: { name: string }) {
  return (
    <CommunitySidebar
      join={<Button variant="outlined">Joined</Button>}
      panel={{
        name,
        kind: 'community',
        href: `/r/${name}`,
        title: `${name}: a made-up community`,
        description: 'Pictures, questions and stories from the people who live with them.',
        createdUtc: 1221282054,
        visibility: 'public',
        quarantined: false,
        nsfw: false,
        members: 48_200,
        icon: sampleAvatar(1),
        subscribed: true,
        rules: [
          { name: 'Be kind', description: '<p>No insults, to anyone.</p>' as SafeHtml },
          { name: 'Stay on topic', description: null },
          { name: 'Credit the photographer', description: null },
        ],
        widgets: [],
      }}
    />
  )
}
