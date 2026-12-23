import type { ComponentProps } from 'react'

type NextFormProps = Omit<ComponentProps<'form'>, 'action'> & {
  action: string
  prefetch?: boolean | null
  replace?: boolean
  scroll?: boolean
}

/**
 * A plain GET form for unit tests. The App Router's `next/form` can't load outside a Next build,
 * and `method="get"` is what a form without a method does.
 */
export function TestForm({
  action,
  prefetch: _prefetch,
  replace: _replace,
  scroll: _scroll,
  ...props
}: NextFormProps) {
  return <form {...props} action={action} method="get" />
}
