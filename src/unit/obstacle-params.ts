import { mulberry32, pick, range } from '../rng';
import type { RampName } from '../render/palette';

/**
 * campfire: logs burning in a ring of stones; brazier: a fire in an iron bowl on legs; tree: a
 * broad leafy tree; pine: a tall conifer; deadTree: bare, crooked branches; bush: a clump of
 * leaves; crate: wooden crates, stacked; barrels: a few barrels; haystack: a domed stack of hay;
 * boulder: a heap of rocks; monument: a statue on a stepped plinth; obelisk: a tall pointed
 * pillar; altar: a stone table with a floating flame; tombstone: a grave marker over a mound;
 * well: a stone well under a little roof; fence: a run of wooden fence; standingStones: a ring
 * of rough menhirs.
 */
export const OBSTACLE_TYPES = [
  'campfire',
  'brazier',
  'tree',
  'pine',
  'deadTree',
  'bush',
  'crate',
  'barrels',
  'haystack',
  'boulder',
  'monument',
  'obelisk',
  'altar',
  'tombstone',
  'well',
  'fence',
  'standingStones',
] as const;
export type ObstacleType = (typeof OBSTACLE_TYPES)[number];

export const STONE_RAMPS: RampName[] = ['fur', 'bone', 'tawny', 'dark', 'paleSkin', 'scales', 'rust', 'verdigris'];
export const TIMBER_RAMPS: RampName[] = ['wood', 'leather', 'hair', 'bone', 'dark'];
export const FOLIAGE_RAMPS: RampName[] = ['green', 'greenSkin', 'scales', 'venom', 'yellow', 'red', 'tawny', 'purple'];

export interface ObstacleParams {
  seed: number;
  type: ObstacleType;
  /** Overall scale. */
  size: number;
  stone: RampName;
  wood: RampName;
  /** Leaves, hay and moss. */
  foliage: RampName;
  metal: RampName;
  /** Fire, and runes and other glowing parts. */
  glow: RampName;
  /** Glowing runes cut into the stone of monuments, obelisks, altars, tombstones and menhirs. */
  runes: boolean;
  /** Moss and creepers over stone and timber. */
  moss: boolean;
  /** A team-coloured banner, cloth or band, where the obstacle has one. */
  team: boolean;
}

const BASE: ObstacleParams = {
  seed: 1,
  type: 'crate',
  size: 1,
  stone: 'fur',
  wood: 'wood',
  foliage: 'green',
  metal: 'steel',
  glow: 'fire',
  runes: false,
  moss: false,
  team: false,
};

export const OBSTACLE_PRESETS: Record<ObstacleType, ObstacleParams> = {
  campfire: { ...BASE, type: 'campfire' },
  brazier: { ...BASE, type: 'brazier', metal: 'blackSteel' },
  tree: { ...BASE, type: 'tree' },
  pine: { ...BASE, type: 'pine', foliage: 'scales', wood: 'leather' },
  deadTree: { ...BASE, type: 'deadTree', wood: 'fur' },
  bush: { ...BASE, type: 'bush' },
  crate: { ...BASE, type: 'crate' },
  barrels: { ...BASE, type: 'barrels', wood: 'leather' },
  haystack: { ...BASE, type: 'haystack', foliage: 'yellow' },
  boulder: { ...BASE, type: 'boulder', moss: true },
  monument: { ...BASE, type: 'monument', stone: 'bone', metal: 'bronze', team: true },
  obelisk: { ...BASE, type: 'obelisk', stone: 'dark', glow: 'arcane', runes: true },
  altar: { ...BASE, type: 'altar', stone: 'fur', glow: 'holy', runes: true, team: true },
  tombstone: { ...BASE, type: 'tombstone', glow: 'venom' },
  well: { ...BASE, type: 'well', moss: true },
  fence: { ...BASE, type: 'fence' },
  standingStones: { ...BASE, type: 'standingStones', glow: 'arcane', runes: true, moss: true },
};

export const DEFAULT_OBSTACLE: ObstacleParams = OBSTACLE_PRESETS.campfire;

/** Fire for fires; any magic colour for runes. */
const GLOWS: RampName[] = ['arcane', 'holy', 'venom', 'fire'];
const FIRES = new Set<ObstacleType>(['campfire', 'brazier']);
const STONY = new Set<ObstacleType>(['boulder', 'monument', 'obelisk', 'altar', 'tombstone', 'well', 'standingStones']);

export function randomObstacle(seed: number): ObstacleParams {
  const rng = mulberry32(seed);
  const base = OBSTACLE_PRESETS[pick(rng, OBSTACLE_TYPES)];
  return {
    ...base,
    seed,
    size: Math.round(base.size * range(rng, 0.9, 1.1) * 100) / 100,
    stone: pick(rng, STONE_RAMPS.slice(0, 5)),
    wood: pick(rng, TIMBER_RAMPS),
    foliage: base.type === 'haystack' ? pick(rng, ['yellow', 'tawny'] as RampName[]) : pick(rng, FOLIAGE_RAMPS.slice(0, 5)),
    glow: FIRES.has(base.type) ? pick(rng, ['fire', 'fire', 'arcane', 'venom'] as RampName[]) : pick(rng, GLOWS),
    runes: STONY.has(base.type) && rng() < 0.4,
    moss: rng() < 0.3,
    team: rng() < 0.4,
  };
}
