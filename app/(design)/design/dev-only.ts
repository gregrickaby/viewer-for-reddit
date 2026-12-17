import { notFound } from 'next/navigation'

/** The design page is for development only: anywhere else it is a 404, before anything reads Reddit. */
export function requireDevelopment() {
  if (process.env.NODE_ENV !== 'development') notFound()
}
