import 'server-only'

import { compactNumber } from '@/lib/format'

import { memberKinds } from './names'

const ONE: Partial<Record<ReturnType<typeof memberKinds>, string>> = {
  communities: 'community',
  people: 'person',
}

/** How many members a custom feed has, such as "1 community" or "3 people". */
export function memberCountLabel(members: string[]): string {
  const kinds = memberKinds(members)
  const count = members.length
  return `${compactNumber(count)} ${count === 1 ? (ONE[kinds] ?? kinds) : kinds}`
}
