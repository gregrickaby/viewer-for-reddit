import 'react'

declare module 'react' {
  interface AnchorHTMLAttributes<T> {
    /** The id of a popover to show while the link has interest (hover or focus). */
    interestfor?: string
  }
}
