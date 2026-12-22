import type { FlairView } from '@/lib/view-models'

/**
 * A flair Reddit sent without a color, in the color the community's sidebar lists for the same
 * template, or else for the same words.
 */
export function withFlairColor(flair: FlairView, known: readonly FlairView[]): FlairView {
  if (flair.backgroundColor) return flair
  const colored = known.filter((entry) => entry.backgroundColor)
  const match =
    colored.find((entry) => flair.templateId && entry.templateId === flair.templateId) ??
    colored.find((entry) => entry.text === flair.text)
  return match
    ? { ...flair, backgroundColor: match.backgroundColor, textColor: match.textColor }
    : flair
}
