import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { readFailure } from '@/components/feed/read-failure'
import { Pulled } from '@/components/islands/pulled'
import { memberKinds } from '@/lib/reddit/names'
import { getMyMultis } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import type { MultiView } from '@/lib/view-models'

const VISIBILITY: Record<MultiView['visibility'], string> = {
  private: 'Private',
  public: 'Public',
  hidden: 'Hidden',
}

function details(multi: MultiView): string {
  const count = multi.subreddits.length
  const kinds = memberKinds(multi.subreddits)
  const one = { communities: 'community', people: 'person' } as Partial<
    Record<typeof kinds, string>
  >
  return `${count} ${count === 1 ? (one[kinds] ?? kinds) : kinds} · ${VISIBILITY[multi.visibility]}`
}

export async function MultiList() {
  let all: MultiView[]
  try {
    all = await getMyMultis()
  } catch (error) {
    return readFailure(error)
  }
  return <Pulled request={{ type: 'multis' }}>{await drawMultis(all)}</Pulled>
}

/** The custom feed rows: the server renders draw them, and so does a pull to refresh. */
export async function drawMultis(all: MultiView[]) {
  if (all.length === 0) {
    return (
      <EmptyState title="No custom feeds yet">
        A custom feed combines several communities into one feed. Create one below.
      </EmptyState>
    )
  }
  const blurNsfw = all.some((multi) => multi.nsfw) && (await getSettings()).blurNsfw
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
          blurred={blurNsfw && multi.nsfw}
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
