/**
 * Lets go of the field on a touch screen, where the on-screen keyboard would cover the results.
 * Other devices are left alone.
 */
export function blurOnCoarsePointer(field: HTMLElement | null) {
  if (field && window.matchMedia('(pointer: coarse)').matches) field.blur()
}
