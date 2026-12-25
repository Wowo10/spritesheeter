/** How the sprite pass marks essential details in its alpha channel; written by materials.ts, read by postprocess.ts. */

/**
 * The sprite pass's alpha on essential details (eyes, and ramps that glow; see materials.ts),
 * 255 on everything else drawn: sampling can tell an eye from hair in the same ramp by it.
 */
export const FEATURE_ALPHA = 128;

/**
 * Details of a face with an identity of their own, written as FEATURE_ALPHA plus this: all the
 * parts of one eye (socket, glow, goggle) are one detail, so they don't compete for its pixel.
 * A mount's are apart from its rider's. Mouth is a skull's nose hole and teeth together.
 */
export const Detail = { EyeL: 1, EyeR: 2, Mouth: 3, BeastEyeL: 4, BeastEyeR: 5 } as const;
export type Detail = (typeof Detail)[keyof typeof Detail];
/** One more than the highest Detail. */
export const DETAIL_COUNT = 6;
