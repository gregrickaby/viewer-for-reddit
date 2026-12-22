/* The post page's content for the page stories: the card, the sort row and the comments. */
import feedPage from '@/app/(app)/feed-page.module.css'
import { CommentBox } from '@/components/design/comments/comment-box'
import { CommentSearch } from '@/components/design/comments/comment-search'
import { CommentSortRow } from '@/components/design/comments/comment-sort-row'
import { CommentThread } from '@/components/design/comments/comment-thread'
import { SummaryButton } from '@/components/design/comments/thread-summary'
import { PostCard } from '@/components/design/post/post-card'
import { commentWith } from '@/components/design/story/comment-sample'
import { base, mediaProps } from '@/components/design/story/post-card-kit'
import { sampleImage } from '@/components/design/story/sample-media'
import { BackLink } from '@/components/design/ui/back-link'
import { SortMenu } from '@/components/design/ui/dropdown-menu'
import thread from '@/components/thread/thread.module.css'

const SORTS = [
  { value: 'confidence', label: 'Best', href: '#best' },
  { value: 'new', label: 'New', href: '#new' },
]

export function ThreadPage() {
  const { community, title } = mediaProps('image')
  return (
    <div className={feedPage.page}>
      <div className={feedPage.page}>
        <PostCard
          {...base}
          author={{ href: '/user/fernfan', name: 'fernfan' }}
          back={
            <nav aria-label="Breadcrumb">
              <BackLink href="/r/DogTraining" label="r/DogTraining" />
            </nav>
          }
          community={community}
          image={sampleImage('4-3')}
          kind="image"
          layout="post"
          title={title}
        />
        <section aria-label="Comments section" className={thread.comments}>
          <h2 className="visually-hidden">84 comments</h2>
          <CommentBox
            action="#"
            id="story-comment"
            label="Comment"
            placeholder="Join the conversation"
            submitLabel="Comment"
          />
          <CommentSortRow>
            <SortMenu current="confidence" id="story-comment-sort" options={SORTS} />
            <CommentSearch action="#comments" clearHref="#comments" />
            <SummaryButton onClick={() => {}} />
          </CommentSortRow>
          <CommentThread label="Comments">
            {commentWith(
              'c1',
              0,
              <p>What a patient dog. Ours would have left by now.</p>,
              commentWith('c2', 1, <p>He was promised a biscuit.</p>),
            )}
            {commentWith('c3', 0, <p>The deck looks great too.</p>)}
          </CommentThread>
        </section>
      </div>
    </div>
  )
}
