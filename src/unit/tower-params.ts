import { mulberry32, pick, range } from '../rng';
import { RANDOM_MAGIC_RAMPS, type RampName } from '../render/palette';
import { PRESETS, type UnitParams } from './params';
import { VEHICLE_PRESETS, type VehicleParams } from './vehicle-params';

/**
 * What's on top. lookout: a guard keeping watch, unarmed as towers go; archer: a bowman (a
 * spear thrower for the orcs); ballista, cannon: as on the siege engines; arcane: a floating
 * crystal shooting bolts; flame: a bowl of fire hurling fireballs.
 */
export const TOWER_WEAPONS = ['lookout', 'archer', 'ballista', 'cannon', 'arcane', 'flame'] as const;
export type TowerWeapon = (typeof TOWER_WEAPONS)[number];

/**
 * stone: an octagonal keep with battlements; wood: a platform on four braced legs, a ladder up
 * the front; orc: a hide-clad stump bristling with spikes; undead: a dark spire with ribs and
 * claws around its top; elf: a living tree with a deck in its crown.
 */
export const TOWER_STYLES = ['stone', 'wood', 'orc', 'undead', 'elf'] as const;
export type TowerStyle = (typeof TOWER_STYLES)[number];

export const TOWER_WALLS: RampName[] = ['fur', 'bone', 'silver', 'tawny', 'wood', 'leather', 'hair', 'blackSteel', 'rust', 'rotSkin', 'dark', 'scales', 'darkRed', 'brick', 'slate', 'plum', 'verdigris'];
export const TOWER_TRIMS: RampName[] = ['wood', 'hair', 'leather', 'fur', 'dark', 'bone', 'blackSteel', 'rust', 'gold', 'silver', 'verdigris'];
export const TOWER_ROOFS: RampName[] = ['team', 'red', 'blue', 'green', 'purple', 'tawny', 'leather', 'hair', 'scales', 'blackSteel', 'verdigris'];

export interface TowerParams {
  seed: number;
  style: TowerStyle;
  weapon: TowerWeapon;
  /** Overall scale. */
  size: number;
  /** Per-part multipliers, on top of size. */
  height: number;
  width: number;
  /** A small roof on posts over a lookout or archer; other weapons stand in the open. */
  roof: boolean;
  /** A team-coloured flag, and cloths hung on the walls. */
  banner: boolean;
  /** A ring of sharpened stakes around its foot. */
  stakes: boolean;
  /** Only the weapon or crew turns to aim, the tower itself always seen from the front; else all of it turns. */
  fixedBase: boolean;
  walls: RampName;
  trim: RampName;
  roofColor: RampName;
  /** The weapon's and crew's metal. */
  metal: RampName;
  /** Windows, and the arcane tower's crystal and the flame tower's fire. */
  light: RampName;
}

/** Part sizes in world units, shared by the model and the tests. */
export interface TowerDims {
  /** Height of the platform's floor. */
  height: number;
  /** Radius of the shaft at its foot and under the platform. */
  foot: number;
  neck: number;
  /** Radius of the platform. */
  deck: number;
}

export function towerDims(p: TowerParams): TowerDims {
  const S = p.size;
  const W = S * p.width;
  const [foot, neck] = { stone: [1.05, 0.88], wood: [1.05, 0.85], orc: [1.1, 0.78], undead: [1.1, 0.68], elf: [0.85, 0.6] }[p.style];
  return { height: 2.9 * S * p.height, foot: foot * W, neck: neck * W, deck: 1.15 * W };
}

/** Whether somebody stands on it, rather than an engine or magic. */
export const hasCrew = (w: TowerWeapon) => w === 'lookout' || w === 'archer';

/** Who stands on the platform, in the style's looks; null without a crew. */
export function crewParams(p: TowerParams): UnitParams | null {
  if (!hasCrew(p.weapon)) return null;
  const watch = p.weapon === 'lookout';
  const base = watch ? PRESETS.guard : PRESETS.archer;
  const common: Partial<UnitParams> = { seed: p.seed, metal: p.metal, shadow: false };
  switch (p.style) {
    case 'stone':
    case 'wood':
      return { ...base, ...common };
    case 'orc':
      return { ...(watch ? PRESETS.guard : PRESETS.skirmisher), ...common, helmet: 'horned', beard: 'none', skin: 'greenSkin', ears: 'pointed', teeth: 'tusks', leftHand: 'none' };
    case 'undead':
      return { ...PRESETS.skeleton, ...common, helmet: 'cap', rightHand: base.rightHand, leftHand: base.leftHand, magic: p.light };
    case 'elf':
      return { ...base, ...common, helmet: 'none', beard: 'none', ears: 'elf', hairStyle: 'long', hair: 'yellow', skin: 'paleSkin' };
  }
}

/** The siege engine whose weapon it carries; null for the others. */
export function engineParams(p: TowerParams): VehicleParams | null {
  if (p.weapon !== 'ballista' && p.weapon !== 'cannon') return null;
  // drawn bigger than on wheels, so it reads from the ground
  return { ...VEHICLE_PRESETS[p.weapon], seed: p.seed, size: (p.weapon === 'cannon' ? 1.3 : 1.6) * p.size, banner: false, metal: p.metal, wood: p.walls === 'wood' ? 'leather' : 'wood' };
}

type Colours = Pick<TowerParams, 'walls' | 'trim' | 'roofColor' | 'light'>;

/** Each style's colours: the first of each is what it brings when picked, the rest for random towers. */
const LOOKS: Record<TowerStyle, { [K in keyof Colours]: RampName[] }> = {
  stone: { walls: ['fur', 'bone', 'silver', 'tawny'], trim: ['wood', 'hair', 'leather'], roofColor: ['team', 'blue', 'red'], light: ['holy', 'fire'] },
  wood: { walls: ['wood', 'leather'], trim: ['hair', 'leather'], roofColor: ['team', 'tawny', 'red'], light: ['holy', 'fire'] },
  orc: { walls: ['leather', 'hair', 'rust'], trim: ['bone', 'blackSteel', 'rust'], roofColor: ['team', 'tawny', 'red'], light: ['fire'] },
  undead: { walls: ['blackSteel', 'rotSkin', 'fur'], trim: ['bone', 'dark'], roofColor: ['team', 'purple', 'blackSteel'], light: ['venom', 'arcane'] },
  elf: { walls: ['wood', 'leather', 'hair'], trim: ['gold', 'silver', 'verdigris'], roofColor: ['green', 'scales', 'verdigris'], light: ['holy', 'arcane', 'venom'] },
};

/** `p` in another style, with that style's usual colours. */
export function styleTower(p: TowerParams, style: TowerStyle): TowerParams {
  const { walls, trim, roofColor, light } = LOOKS[style];
  return { ...p, style, walls: walls[0], trim: trim[0], roofColor: roofColor[0], light: light[0] };
}

const BASE: TowerParams = {
  seed: 1,
  style: 'stone',
  weapon: 'archer',
  size: 1,
  height: 1,
  width: 1,
  roof: true,
  banner: true,
  stakes: false,
  fixedBase: true,
  walls: 'fur',
  trim: 'wood',
  roofColor: 'team',
  metal: 'steel',
  light: 'holy',
};
const preset = (style: TowerStyle, weapon: TowerWeapon, more: Partial<TowerParams> = {}): TowerParams => ({ ...styleTower(BASE, style), weapon, ...more });

export const TOWER_PRESETS: Record<string, TowerParams> = {
  scoutTower: preset('wood', 'lookout'),
  guardTower: preset('stone', 'archer'),
  ballistaTower: preset('stone', 'ballista', { height: 0.9 }),
  cannonTower: preset('stone', 'cannon', { height: 0.85, width: 1.1, metal: 'blackSteel' }),
  arcaneTower: preset('stone', 'arcane', { walls: 'bone', trim: 'gold', light: 'arcane', height: 1.1, width: 0.9 }),
  watchTower: preset('orc', 'archer', { stakes: true }),
  flameTower: preset('orc', 'flame', { height: 0.9, walls: 'hair' }),
  spiritTower: preset('undead', 'arcane'),
  boneTower: preset('undead', 'archer', { light: 'arcane', roof: false }),
  treeTower: preset('elf', 'archer'),
  moonTower: preset('elf', 'arcane', { light: 'arcane', trim: 'silver' }),
};

export function randomTower(seed: number): TowerParams {
  const rng = mulberry32(seed);
  const style = pick(rng, TOWER_STYLES);
  const look = LOOKS[style];
  const vary = (by: number) => Math.round(range(rng, 1 - by, 1 + by) * 100) / 100;
  // one in eight only keeps watch
  const weapon = rng() < 0.125 ? 'lookout' : pick(rng, TOWER_WEAPONS.slice(1));
  return {
    ...BASE,
    seed,
    style,
    weapon,
    size: vary(0.05),
    height: vary(0.15),
    width: vary(0.1),
    roof: rng() < 0.7,
    banner: rng() < 0.8,
    stakes: rng() < (style === 'orc' ? 0.7 : 0.2),
    walls: pick(rng, look.walls),
    trim: pick(rng, look.trim),
    roofColor: pick(rng, look.roofColor),
    metal: pick(rng, ['steel', 'bronze', 'blackSteel'] as RampName[]),
    light: weapon === 'flame' ? pick(rng, ['fire', 'fire', 'fire', 'venom'] as RampName[]) : weapon === 'arcane' ? pick(rng, RANDOM_MAGIC_RAMPS.slice(0, 3)) : pick(rng, look.light),
  };
}
