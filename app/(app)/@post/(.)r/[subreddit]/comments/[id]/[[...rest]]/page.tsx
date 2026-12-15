import PostPage from '@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page'
import { PostStack } from '@/components/islands/post-stack'

export { generateMetadata } from '@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page'

/**
 * A post opened from inside the app: it slides over the page it came from,
 * which stays rendered underneath, so swiping right goes back. A shared link
 * or a reload renders the full post page instead.
 */
export default function PostOverPage(props: PageProps<'/r/[subreddit]/comments/[id]/[[...rest]]'>) {
  return (
    <PostStack>
      <PostPage {...props} />
    </PostStack>
  )
}
