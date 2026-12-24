/** The starting volume, and the one the speaker restores when someone unmutes a silent video. */
export const RESTORED_VOLUME = 0.25

/** What each video reported once given its starting volume. iOS drops the write and reads 1. */
export const startingVolumes = new WeakMap<HTMLMediaElement, number>()
