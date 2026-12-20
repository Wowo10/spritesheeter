import type { ObstacleParams } from '../unit/obstacle-params';
import { DEFAULT_FRAME_COUNTS, type AnimationName, type FrameCounts } from './humanoid-anims';
import { keys } from './keys';
import type { AnimationDef, ObstaclePose } from './types';

type ObstacleAnimationDef = AnimationDef<ObstacleParams, ObstaclePose>;
type PoseFn = (t: number) => ObstaclePose;

/** The rows an obstacle fills: it stands there, flares up, takes hits and is wrecked. */
export const OBSTACLE_ROWS: AnimationName[] = ['idle', 'work', 'hit', 'death'];

/** Burning steadily, the runes glowing, a breeze stirring the leaves. */
function idle(t: number): ObstaclePose {
  return { fire: { scale: 1, flicker: t }, glow: 0.8, sway: 2.5 * Math.sin(t * Math.PI * 2) };
}

/** Roused: the fire roars up and flickers twice as fast, every rune blazes, the wind gusts. */
function work(t: number): ObstaclePose {
  const phase = t * Math.PI * 2;
  return { fire: { scale: 1.35 + 0.1 * Math.sin(2 * phase), flicker: 2 * t }, glow: 1, sway: 3 + 4 * Math.sin(phase) };
}

/** Struck: a jolt that dies away, the fire knocked low and the runes dimmed for a moment. */
function hit(t: number): ObstaclePose {
  const r = keys(t, [[0, 0], [0.2, 1], [1, 0]]);
  return {
    fire: { scale: 1 - 0.4 * r, flicker: t },
    glow: t > 0.1 && t < 0.45 ? 0.3 : 0.8,
    sway: -8 * r * Math.cos(t * Math.PI * 3),
    shake: [0.05 * r * Math.cos(t * Math.PI * 5), 0.025 * r * Math.sin(t * Math.PI * 7)],
  };
}

/** Wrecked: a shudder, the fire dies and the runes go dark, and its loose parts fall and scatter. */
function death(t: number): ObstaclePose {
  return {
    fire: { scale: keys(t, [[0, 1], [0.4, 0]]), flicker: t },
    glow: keys(t, [[0, 0.8], [0.3, 0]]),
    sway: 0,
    shake: [0.04 * Math.sin(t * Math.PI * 6) * keys(t, [[0, 1], [0.3, 0]]), 0],
    wreck: keys(t, [[0, 0], [0.15, 0], [1, 1]]),
  };
}

/** Timing as for the other unit types, so all sheets line up. */
export function obstacleAnimations(counts: FrameCounts = DEFAULT_FRAME_COUNTS): ObstacleAnimationDef[] {
  const all: [AnimationName, number, boolean, PoseFn][] = [
    ['idle', 6, true, idle],
    ['work', 8, true, work],
    ['hit', 10, false, hit],
    ['death', 6, false, death],
  ];
  return all.map(([name, fps, loop, pose]) => ({ name, frames: counts[name], fps, loop, pose: (t: number) => pose(t) }));
}
