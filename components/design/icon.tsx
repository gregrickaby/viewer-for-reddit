import type { ReactNode } from 'react'

export const ICON_NAMES = [
  'back',
  'chevron-down',
  'close',
  'comment',
  'communities-filled',
  'communities',
  'community-fill',
  'downvote-filled',
  'downvote',
  'home-filled',
  'home',
  'more',
  'saved-filled',
  'saved',
  'search-filled',
  'search',
  'share',
  'upvote-filled',
  'upvote',
  'you-filled',
  'you',
] as const

export type IconName = (typeof ICON_NAMES)[number]

const SHAPES: Record<IconName, ReactNode> = {
  back: (
    <>
      <path
        d="M19.5 12H4.5M11 5.5 4.5 12l6.5 6.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  'chevron-down': (
    <>
      <path
        d="M6 9 12 15 18 9"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  close: (
    <>
      <path
        d="M6 6l12 12M18 6 6 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  comment: (
    <>
      <path
        d="M12.05 2.83C11.44 2.83 10.81 2.9 10.17 3.02C6.59 3.73 3.73 6.63 3.05 10.22C2.48 13.27 3.42 16.13 5.26 18.15L3.02 20.39C2.73 20.68 2.93 21.17 3.34 21.17L12.05 21.17C16.94 21.17 20.9 17.45 21.2 12.57C21.52 7.25 17.3 2.83 12.05 2.83ZM12.05 4.08C14.25 4.08 16.3 4.97 17.82 6.58C19.33 8.18 20.08 10.28 19.95 12.49C19.69 16.73 16.3 19.92 12.05 19.92L5.26 19.92L6.99 18.19L6.18 17.31C4.5 15.46 3.81 12.96 4.28 10.45C4.87 7.35 7.33 4.86 10.42 4.25C10.96 4.14 11.51 4.08 12.05 4.08Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </>
  ),
  'community-fill': (
    <g transform="scale(1.2)">
      <path
        d="M11.977 13.79h-1.955l4.549-10.715a.81.81 0 00-.381-1.032C12.447 1.12 10.37.747 8.179 1.18c-3.612.716-6.471 3.68-7.059 7.316a9.01 9.01 0 0010.409 10.377c3.735-.616 6.741-3.635 7.347-7.371.453-2.8-.388-5.405-2.017-7.322a.505.505 0 00-.853.119l-4.029 9.49ZM9.98 8.118a1.752 1.752 0 00-1.148.167 1.664 1.664 0 00-.651.596 1.703 1.703 0 00-.258.948v3.96H5.998V6.322h1.876v1.074h.035c.251-.344.567-.628.948-.851a2.55 2.55 0 011.311-.335c.172 0 .335.014.488.042.153.028.267.058.342.09l-.774 1.849a.766.766 0 00-.244-.073Z"
        fill="currentColor"
      />
    </g>
  ),
  'communities-filled': (
    <>
      <circle cx="9" cy="8.2" fill="currentColor" r="4.2" />
      <path
        d="M2.9 19.6c0-3.3 2.6-5.4 6.1-5.4s6.1 2.1 6.1 5.4a.65.65 0 0 1-.65.65H3.55a.65.65 0 0 1-.65-.65Z"
        fill="currentColor"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
      <path
        d="M15.2 4.8a3.6 3.6 0 0 1 0 6.8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
      <path
        d="M17.6 14.6c2.1.7 3.5 2.5 3.5 5a.65.65 0 0 1-.65.65H18.2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  communities: (
    <>
      <circle cx="9" cy="8.2" r="3.6" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M2.9 19.6c0-3.3 2.6-5.4 6.1-5.4s6.1 2.1 6.1 5.4a.65.65 0 0 1-.65.65H3.55a.65.65 0 0 1-.65-.65Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
      <path
        d="M15.2 4.8a3.6 3.6 0 0 1 0 6.8"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
      <path
        d="M17.6 14.6c2.1.7 3.5 2.5 3.5 5a.65.65 0 0 1-.65.65H18.2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  'downvote-filled': (
    <>
      <path
        d="M12 2.01C9.79 2.01 8 3.8 8 6.01L8 10L4 10C2.2 10 1.32 12.19 2.62 13.43L11.34 21.73C11.52 21.9 11.76 21.99 12 21.99C12.24 21.99 12.48 21.9 12.66 21.73L21.38 13.43C22.68 12.19 21.8 10 20 10L15.99 10L15.99 6.01C15.99 3.8 14.21 2.01 12 2.01Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </>
  ),
  downvote: (
    <>
      <path
        d="M12 2.01C9.79 2.01 8 3.8 8 6.01L8 10L4 10C2.2 10 1.32 12.19 2.62 13.43L11.34 21.73C11.52 21.9 11.76 21.99 12 21.99C12.24 21.99 12.48 21.9 12.66 21.73L21.38 13.43C22.68 12.19 21.8 10 20 10L15.99 10L15.99 6.01C15.99 3.8 14.21 2.01 12 2.01ZM12 3.26C13.51 3.26 14.74 4.49 14.74 6.01L14.74 11.25L20 11.25C20.46 11.25 20.64 11.58 20.69 11.72C20.75 11.86 20.84 12.22 20.52 12.53L12 20.63L3.48 12.53C3.16 12.22 3.25 11.86 3.31 11.72C3.36 11.58 3.54 11.25 4 11.25L9.25 11.25L9.25 6.01C9.25 4.49 10.49 3.26 12 3.26Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </>
  ),
  'home-filled': (
    <>
      <path
        d="M4 10.9 11.1 4.6a1.4 1.4 0 0 1 1.8 0L20 10.9V18.5a1.75 1.75 0 0 1-1.75 1.75H14.6V15a1 1 0 0 0-1-1h-3.2a1 1 0 0 0-1 1v5.25H5.75A1.75 1.75 0 0 1 4 18.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  home: (
    <>
      <path
        d="M4 10.9 11.1 4.6a1.4 1.4 0 0 1 1.8 0L20 10.9V18.5a1.75 1.75 0 0 1-1.75 1.75H14.6V15a1 1 0 0 0-1-1h-3.2a1 1 0 0 0-1 1v5.25H5.75A1.75 1.75 0 0 1 4 18.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  more: (
    <>
      <circle cx="5.25" cy="12" fill="currentColor" r="1.6" />
      <circle cx="12" cy="12" fill="currentColor" r="1.6" />
      <circle cx="18.75" cy="12" fill="currentColor" r="1.6" />
    </>
  ),
  'saved-filled': (
    <>
      <path
        d="M6 5.75A1.75 1.75 0 0 1 7.75 4h8.5A1.75 1.75 0 0 1 18 5.75V19.3a.7.7 0 0 1-1.1.57L12 16.4l-4.9 3.47A.7.7 0 0 1 6 19.3Z"
        fill="currentColor"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  saved: (
    <>
      <path
        d="M6 5.75A1.75 1.75 0 0 1 7.75 4h8.5A1.75 1.75 0 0 1 18 5.75V19.3a.7.7 0 0 1-1.1.57L12 16.4l-4.9 3.47A.7.7 0 0 1 6 19.3Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  'search-filled': (
    <>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M15.8 15.8 20 20"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M15.8 15.8 20.25 20.25"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  share: (
    <>
      <path
        d="M14.29 17.1L14.29 14.51C14.29 14.35 14.23 14.19 14.11 14.07C13.99 13.95 13.83 13.89 13.67 13.89L11.83 13.89C10.4 13.83 8.97 14.1 7.66 14.67C6.35 15.25 5.19 16.12 4.26 17.21C4.49 12.68 8.78 8.78 13.66 8.78C13.83 8.78 13.99 8.71 14.1 8.59C14.22 8.48 14.29 8.32 14.29 8.15L14.29 5.53L19.57 11.31ZM20.8 10.8L14.33 3.73C14.23 3.63 14.09 3.55 13.94 3.53C13.8 3.5 13.64 3.51 13.51 3.57C13.37 3.63 13.25 3.72 13.17 3.85C13.08 3.97 13.04 4.12 13.04 4.27L13.04 7.55C7.62 7.88 3 12.43 3 17.59L3 20.5L4.27 20.5C4.52 17.51 7.81 15.13 11.83 15.13L13.04 15.13L13.04 18.36C13.04 18.51 13.08 18.66 13.17 18.78C13.25 18.9 13.37 19 13.51 19.06C13.65 19.11 13.81 19.13 13.96 19.09C14.11 19.06 14.25 18.98 14.35 18.87L20.78 11.85C20.85 11.78 20.9 11.7 20.94 11.6C20.98 11.51 21 11.41 21 11.31C21 11.12 20.93 10.94 20.8 10.8Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </>
  ),
  'upvote-filled': (
    <>
      <path
        d="M12 2.01C11.76 2.01 11.52 2.1 11.34 2.27L2.62 10.57C1.32 11.81 2.2 14 4 14L8.01 14L8.01 18C8.01 20.2 9.79 21.99 12 21.99C14.21 21.99 16 20.2 16 18L16 14L20 14C21.8 14 22.68 11.81 21.38 10.57L12.66 2.27C12.48 2.1 12.24 2.01 12 2.01Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </>
  ),
  upvote: (
    <>
      <path
        d="M12 2.01C11.76 2.01 11.52 2.1 11.34 2.27L2.62 10.57C1.32 11.81 2.2 14 4 14L8.01 14L8.01 18C8.01 20.2 9.79 21.99 12 21.99C14.21 21.99 16 20.2 16 18L16 14L20 14C21.8 14 22.68 11.81 21.38 10.57L12.66 2.27C12.48 2.1 12.24 2.01 12 2.01ZM12 3.37L20.52 11.47C20.84 11.78 20.75 12.14 20.69 12.28C20.64 12.42 20.46 12.75 20 12.75L14.75 12.75L14.75 18C14.75 19.51 13.51 20.74 12 20.74C10.49 20.74 9.26 19.51 9.26 18L9.26 12.75L4 12.75C3.54 12.75 3.36 12.42 3.31 12.28C3.25 12.14 3.16 11.78 3.48 11.47Z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </>
  ),
  'you-filled': (
    <>
      <circle cx="12" cy="8.1" fill="currentColor" r="4.7" />
      <path
        d="M4.2 19.4c0-3.6 3.4-5.7 7.8-5.7s7.8 2.1 7.8 5.7a.85.85 0 0 1-.85.85H5.05a.85.85 0 0 1-.85-.85Z"
        fill="currentColor"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
  you: (
    <>
      <circle cx="12" cy="8.1" r="4.1" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M4.2 19.4c0-3.6 3.4-5.7 7.8-5.7s7.8 2.1 7.8 5.7a.85.85 0 0 1-.85.85H5.05a.85.85 0 0 1-.85-.85Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
    </>
  ),
}

interface IconProps {
  name: IconName
  /** Pixel size of the square icon. */
  size?: number
  /** Names an icon that stands alone. Inside a button or link, name the control instead. */
  title?: string
}

/** One of the 21 design icons, drawn in the surrounding text color. */
export function Icon({ name, size = 24, title }: IconProps) {
  return (
    <svg
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
      focusable="false"
      height={size}
      role={title ? 'img' : undefined}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      {SHAPES[name]}
    </svg>
  )
}
