/* The volume arithmetic the player and its controls share. It is apart from the controls, which load later. */

const KEY_STEP = 0.1

/** The slider's position for a volume. The slider is quadratic: finer at the quiet end. */
export function sliderFromVolume(volume: number): number {
  return Math.sqrt(Math.min(1, Math.max(0, volume)))
}

/** The volume for a slider position. */
export function volumeFromSlider(position: number): number {
  const clamped = Math.min(1, Math.max(0, position))
  return Math.round(clamped * clamped * 10000) / 10000
}

/** The slider position after an arrow key, or `null` for any other key. */
export function volumeKeyTarget(key: string, position: number): number | null {
  const step = key === 'ArrowUp' || key === 'ArrowRight' ? KEY_STEP : -KEY_STEP
  if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(key)) return null
  return Math.min(1, Math.max(0, Math.round((position + step) * 100) / 100))
}
