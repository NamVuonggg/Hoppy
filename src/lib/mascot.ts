/**
 * Hoppy's clips (`public/mascot/*.webp`, 160 px lossy animated WebP made with `img2webp -lossy -q 85` from the artist's 512 px
 * GIFs, 25 fps): each starts and ends on the same resting face, so one can follow another unseen. Lengths in milliseconds;
 * `tests/mascot.test.cjs` checks them against the files. `still.webp` is the resting face, for reduced motion.
 */
export const CLIPS = { blink: 2600, look: 2400, curious: 4000 } as const
export type ClipName = keyof typeof CLIPS
export const CLIP_NAMES = Object.keys(CLIPS) as ClipName[]
export const STILL = '/mascot/still.webp'
export const clipUrl = (name: ClipName): string => `/mascot/${name}.webp`

/** The next clip: any other than the last one */
export function nextClip(last?: ClipName, random: () => number = Math.random): ClipName {
  const others = CLIP_NAMES.filter((c) => c !== last)
  return others[Math.min(others.length - 1, Math.floor(random() * others.length))]!
}
