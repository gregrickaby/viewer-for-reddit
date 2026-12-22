const WAIT_MS = 8000

/**
 * A still from the video, as a JPEG, taken in the browser. Rejects when the browser can't decode
 * the file, which some MOV and HEVC videos hit, so the form asks for a poster picture instead.
 */
export function takeFrame(file: Blob, waitMs = WAIT_MS): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    const timer = setTimeout(() => fail(), waitMs)
    function done() {
      clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
    function fail() {
      done()
      reject(new Error('No frame'))
    }
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.addEventListener('error', fail, { once: true })
    // A moment in, past a black first frame.
    video.addEventListener(
      'loadeddata',
      () => {
        video.currentTime = Math.min(1, (video.duration || 0) / 2)
      },
      { once: true },
    )
    video.addEventListener(
      'seeked',
      () => {
        const canvas = document.createElement('canvas')
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const context = canvas.getContext('2d')
        if (!context || !canvas.width || !canvas.height) return fail()
        context.drawImage(video, 0, 0)
        canvas.toBlob(
          (blob) => {
            if (!blob) return fail()
            done()
            resolve(blob)
          },
          'image/jpeg',
          0.9,
        )
      },
      { once: true },
    )
    video.src = url
  })
}
