import type { ReportReason } from '@/components/design/ui/report-panel'

/**
 * Reddit's own rules, offered by the report panel. A community's rules aren't fetched when a feed
 * renders, so they aren't offered.
 */
export const SITE_REPORT_REASONS: ReportReason[] = [
  { value: 'Spam', label: 'Spam' },
  { value: 'Harassment', label: 'Harassment' },
  { value: 'Hate', label: 'Hate' },
  { value: 'Threatening violence', label: 'Threatening violence' },
  { value: 'Personal information', label: 'Sharing personal information' },
  { value: 'Impersonation', label: 'Impersonation' },
  { value: 'Copyright violation', label: 'Copyright violation' },
  { value: 'Self-harm or suicide', label: 'Self-harm or suicide' },
]
