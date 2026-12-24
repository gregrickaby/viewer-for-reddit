'use client'

import { useHydrated } from '@/lib/browser/use-hydrated'

/**
 * The hidden `next` of a sign-in form, streamed into it. Without JavaScript it stays in a hidden
 * element outside the form, so the server HTML names the form. With it, the input belongs to the
 * form around it, since a page kept hidden can hold a form with the same id.
 */
export function NextInput({ form, value }: { form: string; value: string }) {
  return <input form={useHydrated() ? undefined : form} name="next" type="hidden" value={value} />
}
