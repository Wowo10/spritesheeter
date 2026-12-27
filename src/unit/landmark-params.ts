import { mulberry32, pick, range } from '../rng';
import type { RampName } from '../render/palette';

/**
 * windmill: an octagonal mill with four turning sails; mine: a timbered tunnel into a mound,
 * under a winding tower; forge: a bottle kiln beside an open smithy with a trip hammer; temple:
 * a colonnade on steps; portal: a stone ring that magic swirls in; hatchery: a living mound
 * among eggs; mushroomHouse: a home in a toadstool; skullCave: a giant skull, its mouth a cave;
 * gearWorkshop: a brick workshop, meshing cogs on its front.
 */
export const LANDMARK_TYPES = ['windmill', 'mine', 'forge', 'temple', 'portal', 'hatchery', 'mushroomHouse', 'skullCave', 'gearWorkshop'] as const;
export type LandmarkType = (typeof LANDMARK_TYPES)[number];

export const LANDMARK_ROOFS: RampName[] = ['team', 'red', 'blue', 'green', 'purple', 'tawny', 'wood', 'leather', 'fur', 'slate', 'brick', 'darkRed', 'plum', 'scales', 'rotSkin', 'dark', 'blackSteel', 'verdigris', 'gold'];

export interface LandmarkParams {
  seed: number;
  type: LandmarkType;
  /** Overall scale. */
  size: number;
  /** Stretches it upward, on top of size. */
  height: number;
  /** What lies around it: sacks, ore, braziers, eggs, small mushrooms. */
  props: boolean;
  /** Its flag, cloths or, on living ones, growths in the team colour. */
  banner: boolean;
  walls: RampName;
  /** Beams, frames, steps, horns and teeth. */
  trim: RampName;
  /** The roof; the mushroom's cap, the rock around the mine and skull, the hatchery's ribs. */
  roofColor: RampName;
  /** Cogs, wheels, bands and tools. */
  metal: RampName;
  /** Windows, fires and magic. */
  light: RampName;
}

type Colours = Pick<LandmarkParams, 'walls' | 'trim' | 'roofColor' | 'metal' | 'light'>;

/** Each type's colours: the first of each is what it brings when picked, the rest for random ones. */
const LOOKS: Record<LandmarkType, { [K in keyof Colours]: RampName[] }> = {
  windmill: { walls: ['bone', 'tawny', 'brick', 'fur'], trim: ['wood', 'hair', 'leather'], roofColor: ['red', 'blue', 'tawny', 'team'], metal: ['steel'], light: ['holy', 'fire'] },
  mine: { walls: ['hair', 'leather'], trim: ['wood', 'leather'], roofColor: ['fur', 'slate', 'brick', 'tawny'], metal: ['steel', 'rust', 'blackSteel'], light: ['holy', 'fire', 'arcane'] },
  forge: { walls: ['brick', 'fur', 'slate', 'darkRed'], trim: ['wood', 'hair'], roofColor: ['slate', 'tawny', 'team'], metal: ['blackSteel', 'steel', 'copper'], light: ['fire'] },
  temple: { walls: ['bone', 'silver', 'tawny', 'paleSkin'], trim: ['bone', 'fur', 'silver'], roofColor: ['blue', 'red', 'verdigris', 'team'], metal: ['gold', 'bronze'], light: ['holy', 'arcane', 'fire'] },
  portal: { walls: ['fur', 'slate', 'plum', 'bone'], trim: ['slate', 'fur', 'dark'], roofColor: ['blackSteel', 'slate'], metal: ['gold', 'silver', 'blackSteel'], light: ['shadow', 'arcane', 'spirit', 'fae', 'venom', 'fire'] },
  hatchery: { walls: ['plum', 'darkRed', 'scales', 'rotSkin'], trim: ['bone', 'tawny'], roofColor: ['darkRed', 'plum', 'rotSkin'], metal: ['blackSteel'], light: ['venom', 'fae', 'fire', 'blood'] },
  mushroomHouse: { walls: ['bone', 'paleSkin', 'tawny'], trim: ['wood', 'leather'], roofColor: ['red', 'purple', 'blue', 'tawny'], metal: ['bronze'], light: ['holy', 'spirit', 'fae'] },
  skullCave: { walls: ['bone', 'paleSkin', 'fur'], trim: ['bone', 'hair', 'blackSteel'], roofColor: ['fur', 'slate', 'darkRed', 'scales'], metal: ['blackSteel', 'rust'], light: ['fire', 'venom', 'shadow', 'spirit', 'blood'] },
  gearWorkshop: { walls: ['brick', 'fur', 'slate', 'tawny'], trim: ['hair', 'wood', 'blackSteel'], roofColor: ['slate', 'verdigris', 'blackSteel', 'team'], metal: ['steel', 'bronze', 'copper', 'gold'], light: ['holy', 'fire', 'arcane'] },
};

/** `p` as another type, with that type's usual colours. */
export function styleLandmark(p: LandmarkParams, type: LandmarkType): LandmarkParams {
  const { walls, trim, roofColor, metal, light } = LOOKS[type];
  return { ...p, type, walls: walls[0], trim: trim[0], roofColor: roofColor[0], metal: metal[0], light: light[0] };
}

const BASE: LandmarkParams = {
  seed: 1,
  type: 'windmill',
  size: 1,
  height: 1,
  props: true,
  banner: true,
  walls: 'bone',
  trim: 'wood',
  roofColor: 'red',
  metal: 'steel',
  light: 'holy',
};

/** One per type, named after it. */
export const LANDMARK_PRESETS = Object.fromEntries(LANDMARK_TYPES.map((type) => [type, styleLandmark(BASE, type)])) as Record<LandmarkType, LandmarkParams>;

export function randomLandmark(seed: number): LandmarkParams {
  const rng = mulberry32(seed);
  const type = pick(rng, LANDMARK_TYPES);
  const look = LOOKS[type];
  const vary = (by: number) => Math.round(range(rng, 1 - by, 1 + by) * 100) / 100;
  return {
    seed,
    type,
    size: vary(0.05),
    height: vary(0.08),
    props: rng() < 0.85,
    banner: rng() < 0.85,
    walls: pick(rng, look.walls),
    trim: pick(rng, look.trim),
    roofColor: pick(rng, look.roofColor),
    metal: pick(rng, look.metal),
    light: pick(rng, look.light),
  };
}
