import { PostingRules } from '@/components/design/community/posting-rules'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { REFUSALS } from '@/components/errors/refusals'
import { PostForm } from '@/components/islands/post-form'
import { RedditHtml } from '@/components/reddit-html'
import { communityName } from '@/lib/format'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getPostingCommunity, getPostingRules, type PostingCommunity } from '@/lib/reddit/posting'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMySubscriptions } from '@/lib/reddit/reads'

import styles from './submit-screen.module.css'

const BLOCKED: Record<NonNullable<PostingCommunity['blocked']>, [string, string]> = {
  banned: ["You're banned here", "You can't post in this community."],
  restricted: ['This community is restricted', 'Only approved people can post here.'],
  flair: [
    'This community requires post flair',
    "Flair can't be set here yet, so post on reddit.com.",
  ],
}

/** The reader's communities for the picker. The sidebar reads the same list, once a request. */
async function myCommunities() {
  const all = await optionalRead('submit-communities', getMySubscriptions, [])
  return all
    .filter((subreddit) => subreddit.kind === 'community')
    .map(({ icon, name }) => ({ icon, name }))
}

/** `/submit`: the form, with no community picked yet. */
export async function SubmitAnywhere() {
  const communities = await myCommunities()
  return (
    <div className={styles.page}>
      <h1 className="visually-hidden">Create post</h1>
      <PostForm
        picker={<CommunityPicker communities={communities} id="submit-community" />}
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
    const refusal = REFUSALS[handleReadError(error)]
    return (
      <EmptyState headingLevel={1} title={`You can't post in ${communityName(name)}`}>
        {refusal ? `This community is ${refusal.label.toLowerCase()}.` : "Reddit doesn't allow it."}
      </EmptyState>
    )
  }
  const [communities, rules] = await Promise.all([myCommunities(), getPostingRules(community.name)])
  const picker = (
    <CommunityPicker communities={communities} id="submit-community" selected={community} />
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
              <EmptyState
                action={
                  community.blocked === 'flair' ? (
                    <ButtonLink href={`https://www.reddit.com/r/${community.name}/submit`}>
                      Post on reddit.com
                    </ButtonLink>
                  ) : undefined
                }
                title={title}
              >
                {reason}
              </EmptyState>
            </>
          ) : (
            <PostForm
              body={community.body}
              key={community.name}
              links={community.links}
              nsfw={community.nsfw}
              picker={picker}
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
