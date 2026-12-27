import type { LandmarkParams } from '../unit/landmark-params';
import { DEFAULT_FRAME_COUNTS, type AnimationName, type FrameCounts } from './humanoid-anims';
import { keys } from './keys';
import type { AnimationDef, LandmarkPose } from './types';

type LandmarkAnimationDef = AnimationDef<LandmarkParams, LandmarkPose>;
type PoseFn = (t: number) => LandmarkPose;

/** At rest: a window blinks, the smoke curls, the flag stirs; a windmill's sails turn slowly. */
const idle: PoseFn = (t) => ({ lights: 0.75, phase: t, work: 0, smoke: 1, flag: 12 * Math.sin(t * Math.PI * 2) });

/** Goes up from bare ground, a part at a time; the last frame is finished. */
const build: PoseFn = (t) => ({ ...idle(0), lights: t >= 1 ? 0.75 : 0, smoke: 0, flag: 0, build: t });

/** Busy: every light on, and its machinery or magic running. Two cycles a loop. */
const work: PoseFn = (t) => ({ lights: 1, phase: 2 * t, work: 1, smoke: 1.3, flag: 25 + 12 * Math.sin(t * Math.PI * 4) });

/** Struck: a jolt, the lights knocked out for a moment, then back as it was. */
const hit: PoseFn = (t) => {
  const r = keys(t, [[0, 0], [0.2, 1], [1, 0]]);
  return {
    ...idle(0),
    lights: t > 0.1 && t < 0.45 ? 0.3 : 0.75,
    shake: [0.06 * r * Math.cos(t * Math.PI * 5), 0.03 * r * Math.sin(t * Math.PI * 7)],
    flag: -30 * r,
  };
};

/** Falls in: the lights die, what's on it drops off, the walls crumble and lean into rubble. */
const death: PoseFn = (t) => ({
  ...idle(0),
  lights: 0.75 * keys(t, [[0, 1], [0.25, 0]]),
  phase: t,
  smoke: keys(t, [[0, 1], [0.3, 0]]),
  shake: [0.05 * Math.sin(t * Math.PI * 6) * (1 - t), 0],
  collapse: keys(t, [[0, 0], [0.15, 0], [1, 1]]),
});

/** The rows of a building, with its timing, so the sheets line up. */
export function landmarkAnimations(counts: FrameCounts = DEFAULT_FRAME_COUNTS): LandmarkAnimationDef[] {
  const all: [AnimationName, number, boolean, PoseFn][] = [
    ['idle', 4, true, idle],
    ['build', 6, false, build],
    ['work', 8, true, work],
    ['hit', 10, false, hit],
    ['death', 6, false, death],
  ];
  return all.map(([name, fps, loop, pose]) => ({ name, frames: counts[name], fps, loop, pose: (t: number) => pose(t) }));
}
