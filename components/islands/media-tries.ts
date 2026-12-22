/** The waits between tries for media Reddit is processing: 10 tries over about 2.5 minutes. */
export const MEDIA_WAITS = [5, 5, 5, 10, 10, 15, 15, 30, 30, 30].map((seconds) => seconds * 1000)
