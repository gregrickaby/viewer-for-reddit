/*
 * Plain, serializable types that Server Components render. The UI never sees
 * raw Reddit objects. This module holds types only, so client islands may
 * import from it.
 */

import type { CommentSort } from '@/lib/url-state'

/**
 * Sanitized HTML. Only `lib/reddit/sanitize.ts` can produce one; it is rendered
 * only by `components/reddit-html.tsx`.
 */
export type SafeHtml = string & { readonly __brand: 'SafeHtml' }

/** Reddit's `likes`: true → 1, false → -1, null → 0. */
export type Vote = -1 | 0 | 1

/** One page of a cursor-paginated listing. */
export interface Page<T> {
  items: T[]
  after: string | null
  before: string | null
}

/** Why content is gone: removed by moderators or Reddit, or deleted by its author. */
export type Removal = 'removed' | 'deleted'

/** `moderator` and `admin` get a badge; Reddit uses other values rarely. */
export type Distinguished = 'moderator' | 'admin' | null

/** A piece of flair: text, or one of the community's emoji (Reddit writes them `:name:`). */
export type FlairPart =
  | { kind: 'text'; text: string }
  | { kind: 'emoji'; name: string; src: string }

export interface FlairView {
  /** The flair as plain text, with emoji as their `:name:` codes. */
  text: string
  parts: FlairPart[]
  /** A validated hex color, or null for the default chip. */
  backgroundColor: string | null
  /** Reddit sends which text color reads on the background. */
  textColor: 'light' | 'dark'
  /** The raw text a post flair filter searches for. Unset when the flair can't be filtered by. */
  filter?: string
  /** The community's flair template it was made from, when Reddit names it. */
  templateId?: string
}

// ── Media ────────────────────────────────────────────────────────────────────

export interface ImageSet {
  src: string
  /** `url 640w, url 960w, …`, including the source. */
  srcSet: string
  /** For a picture shown whole: no preview Reddit cropped, and none wider than it needs. */
  cardSrcSet: string
  /** For the post page: no preview Reddit cropped, including the source. */
  fullSrcSet: string
  width: number
  height: number
  /** Reddit's pre-blurred rendition, used behind the NSFW and spoiler reveal. */
  blurred: { src: string; srcSet: string } | null
}

/** A silent MP4 that loops like a GIF. */
export interface LoopVideo {
  mp4: string
  width: number
  height: number
}

/** HLS with audio, and an MP4 fallback (silent on v.redd.it) when one exists. */
interface StreamVideo {
  hls: string
  mp4Fallback: string | null
  width: number
  height: number
  durationSec: number | null
  /** Reddit's `has_audio`. Left out when Reddit doesn't say. */
  hasAudio?: boolean
}

export type ProviderId =
  | 'youtube'
  | 'vimeo'
  | 'streamable'
  | 'twitch'
  | 'redgifs'
  | 'giphy'
  | 'imgur'
  | 'tiktok'
  | 'spotify'
  | 'soundcloud'

export interface EmbedView {
  provider: ProviderId
  title: string
  iframeSrc: string
  aspectRatio: number
  /** A fixed player height in px (audio players); when set, `aspectRatio` is ignored. */
  height: number | null
  allow: string
  sandbox: string
  originalUrl: string
}

interface ImageMedia {
  type: 'image'
  image: ImageSet
}
export interface AnimatedMedia {
  type: 'animated'
  loop: LoopVideo | null
  gif: ImageSet | null
  poster: ImageSet | null
}
export interface VideoMedia {
  type: 'video'
  video: StreamVideo
  poster: ImageSet | null
}

export interface GalleryItem {
  media: ImageMedia | AnimatedMedia | VideoMedia
  caption: string | null
  outboundUrl: string | null
}

export type PostMedia =
  | { type: 'none' }
  | ImageMedia
  | AnimatedMedia
  | VideoMedia
  | { type: 'gallery'; items: GalleryItem[] }
  | { type: 'embed'; embed: EmbedView; poster: ImageSet | null }
  | { type: 'link'; url: string; domain: string; thumbnail: ImageSet | null }

// ── Posts and comments ───────────────────────────────────────────────────────

export interface PostView {
  /** Written by the signed-in user: they may delete it. */
  mine: boolean
  id: string
  fullname: `t3_${string}`
  subreddit: string
  /** The community's id without its `t5_` prefix. */
  subredditId?: string
  /** null when the account is deleted. */
  author: string | null
  title: string
  /** App-internal path: /r/nextjs/comments/abc123/slug */
  permalink: string
  createdUtc: number
  editedUtc: number | null
  score: number
  hideScore: boolean
  likes: Vote
  numComments: number
  saved: boolean
  flags: { nsfw: boolean; spoiler: boolean; stickied: boolean; locked: boolean; archived: boolean }
  distinguished: Distinguished
  removal: Removal | null
  flair: FlairView | null
  /** The author's flair in this community. */
  authorFlair?: FlairView | null
  /** Self text. */
  body: SafeHtml | null
  /** The reddit.com address of a post that runs only there, such as an interactive game thread. */
  liveUrl?: string | null
  media: PostMedia
  /** The media is a bare link for now, because Reddit is still processing the upload. */
  processing?: 'gallery' | 'video'
  crosspostFrom: {
    subreddit: string
    author: string | null
    permalink: string
    /** The original's title, time and counts, as its listing entry carries them. */
    title: string
    createdUtc: number
    score: number
    hideScore: boolean
    numComments: number
  } | null
  /** The community's picture and color. Set only on a feed that asked Reddit for them. */
  communityIcon?: string | null
  communityNsfw?: boolean
  communityColor?: string | null
  /** The comment sort the moderators chose for this thread, if any (game threads: new). */
  suggestedSort: CommentSort | null
}

/** A person's profile picture. */
export interface AvatarView {
  src: string
  /** The profile is marked NSFW: blurred when the reader blurs NSFW. */
  nsfw: boolean
}

export interface CommentView {
  id: string
  fullname: `t1_${string}`
  /** The post the comment belongs to. */
  postFullname: `t3_${string}` | null
  /** What the comment answers: its post (`t3_`) or another comment (`t1_`). Set on mapped comments. */
  parentFullname?: string
  /** null when the account is deleted. */
  author: string | null
  /** The author's account, `t2_…`, which their picture is read by. */
  authorId?: string | null
  /** null when the comment is deleted or removed (see `removal`). */
  body: SafeHtml | null
  createdUtc: number
  editedUtc: number | null
  score: number
  scoreHidden: boolean
  likes: Vote
  saved: boolean
  flags: {
    stickied: boolean
    locked: boolean
    archived: boolean
    isSubmitter: boolean
    collapsed: boolean
  }
  distinguished: Distinguished
  removal: Removal | null
  flair: FlairView | null
  permalink: string
  depth: number
  /** The post a comment belongs to, when it's listed outside its thread (saved, profiles). */
  context: { postTitle: string; postPermalink: string; subreddit: string } | null
  /** Written by the signed-in user: they may edit and delete it. */
  mine: boolean
  /** The raw markdown, only for the viewer's own comments, to prefill the edit form. */
  bodyMarkdown: string | null
}

/** A post with its comment tree. */
export interface ThreadView {
  post: PostView
  /** The sort the comments are in: the URL's, else the thread's suggested one, else Best. */
  sort: CommentSort
  comments: CommentNode[]
  /** Set when viewing a single comment's thread (`…/comments/<post>/<slug>/<comment>`). */
  focusCommentId: string | null
}

export interface MoreNode {
  kind: 'more'
  id: string
  parentId: string
  depth: number
  /** 0 with no children means "continue this thread" (link to the parent comment). */
  count: number
  children: string[]
  /** The expanded `more` ids whose replies it came with, outermost first. */
  under?: string[]
  /** No click on it can load more within the calls a page makes. */
  spent?: boolean
}

export type CommentNode =
  | { kind: 'comment'; comment: CommentView; replies: CommentNode[] }
  | MoreNode

// ── Live threads ─────────────────────────────────────────────────────────────

export interface LiveEventView {
  id: string
  title: string
  description: SafeHtml | null
  resources: SafeHtml | null
  /** false once the thread is closed: there is nothing left to poll for. */
  live: boolean
  viewers: number | null
  nsfw: boolean
  createdUtc: number
}

export interface LiveUpdateView {
  /** The listing cursor, `LiveUpdate_<uuid>`. */
  name: string
  author: string | null
  body: SafeHtml | null
  createdUtc: number
  stricken: boolean
}

// ── Communities, people, multis ──────────────────────────────────────────────

export interface SubredditView {
  name: string
  /** `t5_` for a subreddit; `t2_` for an account from a people search. */
  fullname: `t5_${string}` | `t2_${string}`
  title: string
  /** App-internal path: /r/name, or /user/name for a followed user's profile. */
  href: string
  kind: 'community' | 'user'
  description: SafeHtml | null
  subscribers: number | null
  /** A person's total karma, on the rows of a people search. */
  karma?: number
  icon: string | null
  banner: string | null
  color: string | null
  nsfw: boolean
  quarantined: boolean
  subscribed: boolean
  favorited: boolean
  /** Reddit's `subreddit_type`: `public`, `restricted`, `private`, `user` or another. */
  type: string
  /** The reader moderates it. */
  moderated: boolean
  createdUtc: number
  /** Set when the community has a wiki. */
  wiki?: boolean
  /** The reader's flair here, from the community's about page. */
  userFlair?: UserFlairView
}

/** A link in a widget: an app route, or an outside address. */
export interface CommunityLink {
  href: string
  internal: boolean
}

export interface CommunityRuleView {
  name: string
  description: SafeHtml | null
}

/** A link of a community's bookmarks menu, or a submenu of them. */
export type CommunityBookmark =
  | { text: string; link: CommunityLink }
  | { text: string; children: { text: string; link: CommunityLink }[] }

/** One of a community's own sidebar boxes. `rules` marks where the rules go. */
export type CommunityWidgetView =
  | { kind: 'text'; title: string; html: SafeHtml }
  | {
      kind: 'buttons'
      title: string
      description: SafeHtml | null
      buttons: {
        text: string
        link: CommunityLink | null
        image: string | null
        width: number | null
        height: number | null
      }[]
    }
  | {
      kind: 'images'
      title: string
      images: {
        src: string
        width: number | null
        height: number | null
        link: CommunityLink | null
      }[]
    }
  | {
      kind: 'communities'
      title: string
      communities: {
        name: string
        kind: 'community' | 'user'
        href: string
        icon: string | null
        color: string | null
        members: number | null
        nsfw: boolean
      }[]
    }
  | {
      kind: 'calendar'
      title: string
      events: {
        title: string
        startUtc: number | null
        allDay: boolean
        location: string | null
        description: string | null
      }[]
    }
  | { kind: 'flair'; title: string; flairs: FlairView[] }
  | { kind: 'moderators'; title: string; names: string[] }
  | { kind: 'rules' }

/** The reader's own flair in a community that has user flair. */
export interface UserFlairView {
  /** Null when they have none. */
  flair: FlairView | null
  /** The flair's template, when Reddit names it. */
  templateId: string | null
  /** The community lets the reader pick their own. */
  assignable: boolean
}

/** What a community's sidebar shows. */
export interface CommunityPanelView {
  /** Without `r/` or `u_`. */
  name: string
  kind: 'community' | 'user'
  href: string
  title: string
  /** The short description as plain text. */
  description: string | null
  createdUtc: number
  visibility: 'public' | 'restricted' | 'private' | null
  quarantined: boolean
  nsfw: boolean
  members: number | null
  icon: string | null
  /** The reader's own: never from a saved copy. */
  subscribed: boolean
  rules: CommunityRuleView[]
  widgets: CommunityWidgetView[]
  /** The community's menu of links, its wiki first. */
  bookmarks?: CommunityBookmark[]
  /** The reader's own: never from a saved copy. Unset when there is nothing to show. */
  userFlair?: UserFlairView
}

export interface UserView {
  name: string
  fullname: `t2_${string}`
  icon: string | null
  karma: { total: number; post: number; comment: number }
  createdUtc: number
  verified: boolean
  premium: boolean
  /** Whether the viewer follows this user. */
  followed: boolean
  bio: string | null
  nsfw: boolean
}

export interface MeView {
  name: string
  icon: string | null
}

/** A profile page's subject: an active account, or one Reddit suspended. */
export type ProfileView = { kind: 'active'; user: UserView } | { kind: 'suspended'; name: string }

/** An entry in a mixed listing (saved items, a profile's overview). */
export type ListItem = { kind: 'post'; post: PostView } | { kind: 'comment'; comment: CommentView }

/** The id of the post a comment is under, from its permalink, or `''`. */
export function commentPostId(comment: CommentView): string {
  return /\/comments\/([a-z0-9]+)\//.exec(comment.permalink)?.[1] ?? ''
}

export function fullnameOf(item: ListItem): string {
  return item.kind === 'post' ? item.post.fullname : item.comment.fullname
}

export interface MultiView {
  name: string
  displayName: string
  owner: string
  /** App-internal path: /m/name for the viewer's own, /user/owner/m/name otherwise. */
  href: string
  visibility: 'private' | 'public' | 'hidden'
  description: SafeHtml | null
  descriptionMd: string
  subreddits: string[]
  canEdit: boolean
  icon: string | null
  nsfw: boolean
}
