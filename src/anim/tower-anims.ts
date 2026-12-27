import { engineParams, type TowerParams } from '../unit/tower-params';
import { DEFAULT_FRAME_COUNTS, type AnimationName, type FrameCounts } from './humanoid-anims';
import { keys } from './keys';
import type { AnimationDef, TowerPose } from './types';
import { vehicleAnimations } from './vehicle-anims';

type TowerAnimationDef = AnimationDef<TowerParams, TowerPose>;
type PoseFn = (t: number, p: TowerParams) => TowerPose;

/** The rows a tower fills; one that only keeps watch has no attack. */
export const TOWER_ROWS: AnimationName[] = ['idle', 'attack', 'death', 'hit', 'build'];

const ENGINE = new Map(vehicleAnimations().map((a) => [a.name, a.pose]));

/** What the engine on top does: its own animation of that name. */
function top(row: 'idle' | 'attack' | 'hit', t: number, p: TowerParams): Pick<TowerPose, 'engine'> {
  const engine = engineParams(p);
  return { engine: engine ? ENGINE.get(row)!(t, engine, 0) : undefined };
}

/** On watch: the flag stirs, the fire flickers, the crystal bobs and turns. */
const idle: PoseFn = (t, p) => ({ ...top('idle', t, p), lit: true, power: 1, charge: 0, phase: t, flag: 12 * Math.sin(t * Math.PI * 2) });

/** One shot; magic gathers, flares and flies off, an arrow just flies. Starts and ends as idle does. */
const attack: PoseFn = (t, p) => ({
  ...idle(0, p),
  ...top('attack', t, p),
  phase: t,
  charge: keys(t, [[0, 0], [0.45, 1], [0.65, 0.2], [1, 0]]),
  shot: t > 0.35 && t < 0.7 ? (t - 0.35) / 0.35 : undefined,
});

/** Struck: a jolt, the windows and magic dimmed for a moment. */
const hit: PoseFn = (t, p) => {
  const r = keys(t, [[0, 0], [0.2, 1], [1, 0]]);
  return {
    ...idle(0, p),
    ...top('hit', t, p),
    lit: t <= 0.1 || t >= 0.6,
    power: 1 - 0.4 * r,
    shake: [0.06 * r * Math.cos(t * Math.PI * 5), 0.03 * r * Math.sin(t * Math.PI * 7)],
    flag: -30 * r,
  };
};

/** Falls in: the lights and magic die, the shaft crumbles and the top comes down with it. */
const death: PoseFn = (t, p) => ({
  ...idle(0, p),
  ...top('hit', keys(t, [[0, 0], [0.4, 0.3]]), p),
  lit: t < 0.2,
  power: keys(t, [[0, 1], [0.4, 0]]),
  shake: [0.05 * Math.sin(t * Math.PI * 6) * (1 - t), 0],
  collapse: keys(t, [[0, 0], [0.12, 0], [1, 1]]),
});

/** Goes up from bare foundations: the shaft inside its scaffold, the platform, and last what stands on it. */
const build: PoseFn = (t, p) => ({ ...idle(0, p), lit: t >= 1, build: t });

/** Timing as for the other unit types, so all sheets line up. */
export function towerAnimations(counts: FrameCounts = DEFAULT_FRAME_COUNTS): TowerAnimationDef[] {
  const all: [AnimationName, number, boolean, PoseFn][] = [
    ['idle', 4, true, idle],
    ['attack', 8, false, attack],
    ['death', 6, false, death],
    ['hit', 10, false, hit],
    ['build', 6, false, build],
  ];
  return all.map(([name, fps, loop, pose]) => ({ name, frames: counts[name], fps, loop, pose }));
}
