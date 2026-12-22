import type { ReportReason } from '@/components/design/ui/report-panel'

/** A community's rules, as its moderators wrote them. */
export const COMMUNITY_RULES: ReportReason[] = [
  { value: 'rule:Pugs only', label: 'Pugs only' },
  { value: 'rule:Be kind', label: 'Be kind to each other' },
  { value: 'rule:No selling', label: 'No selling or ads' },
  { value: 'rule:No medical advice', label: 'Ask a vet, not the internet' },
]

/** Reddit's own rules, offered after the community's. */
export const SITE_RULES: ReportReason[] = [
  { value: 'site:Spam', label: 'Spam' },
  { value: 'site:Harassment', label: 'Harassment' },
  { value: 'site:Hate', label: 'Hate' },
  { value: 'site:Threatening violence', label: 'Threatening violence' },
  { value: 'site:Personal information', label: 'Sharing personal information' },
  { value: 'site:Impersonation', label: 'Impersonation' },
  { value: 'site:Copyright', label: 'Copyright violation' },
  { value: 'site:Self-harm', label: 'Self-harm or suicide' },
]

/** A community with many rules, and a few as long as real ones get. */
export const MANY_RULES: ReportReason[] = [
  {
    value: 'rule:Show a pug',
    label:
      'Every post must show a pug, a pug mix, or the people who live with one. Other breeds, memes and screenshots of other sites are removed',
  },
  { value: 'rule:Be kind', label: 'Be kind to each other' },
  { value: 'rule:No selling', label: 'No selling, ads, or fundraisers' },
  { value: 'rule:No medical advice', label: 'Ask a vet, not the internet' },
  { value: 'rule:Original content', label: 'Original content only' },
  { value: 'rule:Credit artists', label: 'Credit the artist in the title' },
  { value: 'rule:No reposts', label: 'No reposts within 30 days' },
  { value: 'rule:Flair', label: 'Flair your post' },
  { value: 'rule:Title', label: 'Titles describe the picture' },
  { value: 'rule:Spoilers', label: 'Use the spoiler tag for surgery photos' },
  { value: 'rule:Giveaways', label: 'No giveaways' },
  { value: 'rule:Memorials', label: 'Memorials go in the weekly thread' },
  { value: 'rule:Links', label: 'No link shorteners' },
  { value: 'rule:Language', label: 'English in titles' },
  { value: 'rule:Brigading', label: 'No brigading or vote manipulation' },
  { value: 'rule:Meetups', label: 'Meetups are posted on Saturdays' },
]
