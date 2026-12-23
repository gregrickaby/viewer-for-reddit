import { PostingRules } from '@/components/design/community/posting-rules'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { EmptyState } from '@/components/design/ui/empty-state'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { REFUSALS } from '@/components/errors/refusals'
import { rateLimited, refused } from '@/components/feed/read-failure'
import { PostForm } from '@/components/islands/post-form'
import { RedditHtml } from '@/components/reddit-html'
import { getUsername } from '@/lib/auth/session'
import { communityName } from '@/lib/format'
import { RedditRateLimitError } from '@/lib/reddit/errors'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getPostingCommunity, getPostingRules, type PostingCommunity } from '@/lib/reddit/posting'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMySubscriptions } from '@/lib/reddit/reads'
import { readerTag } from '@/lib/reddit/recent'
import { getSettings } from '@/lib/settings'

import styles from './submit-screen.module.css'

const BLOCKED: Record<NonNullable<PostingCommunity['blocked']>, [string, string]> = {
  banned: ["You're banned here", "You can't post in this community."],
  restricted: ['This community is restricted', 'Only approved people can post here.'],
}

/** The reader's communities for the picker. The sidebar reads the same list, once a request. */
async function myCommunities(blurNsfw: boolean) {
  const all = await optionalRead('submit-communities', getMySubscriptions, [])
  return all
    .filter((subreddit) => subreddit.kind === 'community')
    .map(({ icon, name, nsfw }) => ({ blurred: blurNsfw && nsfw, icon, name }))
}

/** Whose draft the form carries. Only a signed-in reader reaches these pages. */
async function draftReader() {
  return readerTag((await getUsername()) ?? '')
}

/** `/submit`: the form, with no community picked yet. */
export async function SubmitAnywhere() {
  const { blurNsfw } = await getSettings()
  const [communities, reader] = await Promise.all([myCommunities(blurNsfw), draftReader()])
  return (
    <div className={styles.page}>
      <h1 className="visually-hidden">Create post</h1>
      <PostForm
        files={{ images: true, videos: true, galleries: true }}
        picker={<CommunityPicker communities={communities} id="submit-community" />}
        reader={reader}
        sr=""
      />
    </div>
  )
}

/** `/r/<name>/submit`: the form for one community, its rules beside it. */
export async function SubmitTo({ name }: { name: string }) {
  let community: PostingCommunity
  try {
    community = await getPostingCommunity(name)
  } catch (error) {
    if (error instanceof RedditRateLimitError) return rateLimited(error)
    const reason = handleReadError(error)
    const refusal = REFUSALS[reason]
    return refused(
      reason,
      <EmptyState headingLevel={1} title={`You can't post in ${communityName(name)}`}>
        {refusal ? `This community is ${refusal.label.toLowerCase()}.` : "Reddit doesn't allow it."}
      </EmptyState>,
    )
  }
  const { blurNsfw } = await getSettings()
  const [communities, rules, reader] = await Promise.all([
    myCommunities(blurNsfw),
    getPostingRules(community.name),
    draftReader(),
  ])
  const picker = (
    <CommunityPicker
      communities={communities}
      id="submit-community"
      selected={{ ...community, blurred: blurNsfw && community.nsfw }}
    />
  )
  const [title, reason] = community.blocked ? BLOCKED[community.blocked] : ['', '']

  return (
    <div className={styles.page}>
      <div className={styles.columns}>
        <div>
          <h1 className="visually-hidden">{`Create post in ${communityName(community.name)}`}</h1>
          {community.blocked ? (
            <>
              <div className={styles.picker}>{picker}</div>
              <EmptyState title={title}>{reason}</EmptyState>
            </>
          ) : (
            <PostForm
              body={community.body}
              files={community.media}
              flair={community.flair}
              key={community.name}
              links={community.links}
              nsfw={community.nsfw}
              picker={picker}
              reader={reader}
              spoilers={community.spoilers}
              sr={community.name}
            />
          )}
        </div>
        {rules.length > 0 ? (
          <PostingRules
            name={community.name}
            rules={rules.map((rule) => ({
              name: rule.name,
              description: rule.description ? (
                <FormattedText place="post">
                  <RedditHtml html={rule.description} />
                </FormattedText>
              ) : undefined,
            }))}
            title={community.title}
          />
        ) : null}
      </div>
    </div>
  )
}
