/**
 * Lets go of the field on a touch screen, where the on-screen keyboard would cover the results.
 * On other devices focus stays in the field.
 */
export function blurOnCoarsePointer(field: HTMLElement | null) {
  if (field && window.matchMedia('(pointer: coarse)').matches) field.blur()
}
