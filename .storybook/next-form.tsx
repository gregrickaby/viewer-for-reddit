import type NextForm from 'next/dist/client/app-dir/form'
import type { ComponentProps } from 'react'

/*
 * Storybook's stand-in for next/form, which outside a Next.js build is the Pages Router's and
 * logs an error for `prefetch`. It is the plain form the real one renders: the App Router's can't
 * load here.
 */
export default function Form({
  prefetch: _prefetch,
  replace: _replace,
  scroll: _scroll,
  ...props
}: ComponentProps<typeof NextForm>) {
  return <form {...props} />
}
