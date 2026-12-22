import type { ComponentType, ReactNode } from 'react'

import { Comment } from '@/components/design/comments/comment'
import { CommentMenu } from '@/components/design/comments/comment-menu'
import { CommentMore } from '@/components/design/comments/comment-more'
import { VoteComment } from '@/components/design/post/vote'
import { noop } from '@/components/design/story/menu-play'
import { isWide } from '@/components/design/story/post-card-kit'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'
import { FormattedText } from '@/components/design/ui/formatted-text'

/** Where every sample comment's page is, before its id. */
export const PERMALINK_BASE = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern/'

/**
 * One sample comment with the formatted text in `body`, and `replies` one level deeper. `deeper`
 * is the link that takes the place of the replies on the last level a narrow list shows.
 */
export function commentWith(
  id: string,
  depth: number,
  body: ReactNode,
  replies?: ReactNode,
  deeper?: ReactNode,
) {
  return (
    <Comment
      author="fernfan"
      authorHref="/user/fernfan"
      avatar={sampleAvatar((depth % 4) + 1)}
      body={<FormattedText>{body}</FormattedText>}
      dateTime="2026-12-13T12:00:00.000Z"
      deeper={deeper}
      depth={depth}
      id={id}
      key={id}
      more={
        <CommentMenu
          commentId={id}
          copyMarkdown={{ onClick: noop }}
          openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
        />
      }
      permalink={`${PERMALINK_BASE}${id}`}
      replies={replies}
      reply={<Action icon="comment" label="Reply" place="comment" />}
      score={14}
      share={<Action icon="share" label="Share" place="comment" />}
      time="3d ago"
      vote={<VoteComment count="14" score={14} vote="none" />}
    />
  )
}

/** A thread column of an exact width, so the list's width is the number a rule is tested at. */
export function inDeepColumn(wide: number, phone: number) {
  return (Story: ComponentType) => (
    <div data-deep-column style={{ width: isWide() ? wide : phone }}>
      <Story />
    </div>
  )
}

/**
 * A chain of ten comments, each with a link to the rest. The comment on `textLevel` (1 to 10)
 * holds the long text, the others a single line.
 */
export function deepChain(textLevel: number, text: ReactNode) {
  const href = (level: number) => `${PERMALINK_BASE}deep${level}`
  let chain: ReactNode = commentWith(
    'deep10',
    9,
    textLevel === 10 ? text : <p>The roots were a soggy mat, so I am repotting today.</p>,
  )
  for (let level = 9; level >= 1; level--) {
    chain = commentWith(
      `deep${level}`,
      level - 1,
      level === textLevel ? text : <p>Cut back the yellow fronds and let the soil dry out.</p>,
      chain,
      <CommentMore count={10 - level} href={href(level)} key={`deep${level}-deeper`} />,
    )
  }
  return chain
}
