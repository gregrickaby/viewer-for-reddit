/** Whether any element is fullscreen. Fullscreen hides the rest of the page, so every player reads as scrolled away. */
export function inFullscreen(): boolean {
  const doc = document as Document & { webkitFullscreenElement?: Element | null }
  return Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement)
}
