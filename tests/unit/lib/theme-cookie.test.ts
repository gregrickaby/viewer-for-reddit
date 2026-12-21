import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { SETTINGS_MAX_AGE, THEME_COOKIE } from '@/lib/theme-cookie'

const read = (file: string) => readFileSync(path.join(process.cwd(), file), 'utf8')

describe('theme cookie', () => {
  it('names the cookie and keeps it a year', () => {
    expect(THEME_COOKIE).toBe('rv_theme')
    expect(SETTINGS_MAX_AGE).toBe(60 * 60 * 24 * 365)
  })

  it('has one home that the server, the picker and the layout script all use', () => {
    expect(read('lib/theme-cookie.ts')).not.toMatch(/import 'server-only'/)
    for (const file of [
      'lib/settings.ts',
      'app/actions/settings.ts',
      'components/islands/theme-setting.tsx',
      'app/layout.tsx',
    ]) {
      const source = read(file)
      expect(source, file).toContain('@/lib/theme-cookie')
      expect(source, file).not.toContain('rv_theme')
    }
  })
})
