import 'server-only'

import * as z from 'zod'

import { FULLNAME_PATTERN } from '@/lib/url-state'

/** A Reddit fullname such as `t3_abc123`, as a Server Action receives one. */
export const Fullname = z.string().regex(FULLNAME_PATTERN)
