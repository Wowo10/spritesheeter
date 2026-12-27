import { mulberry32, pick, range, type Rng } from '../rng';
import { MAGIC_RAMPS, type RampName } from '../render/palette';

/**
 * gable: two slopes meeting at a ridge along the block's long side; hip: sloping on all four
 * sides to a point; flat: a flat top behind a crenellated parapet; spire: a tall, steep point;
 * dome: a rounded cap; stepped: shrinking tiers, a ziggurat; broken: a gable fallen in, rafters
 * showing through; hide: a tent of skins over poles; leaf: a crown of foliage; crystal: a
 * glowing crystal floating over a flat cap; slab: heavy courses of stone, one on another; onion:
 * a swelling dome drawn to a point; steep: a tall gable. 'mixed' lets each block pick, as its style would.
 */
export const ROOFS = ['mixed', 'gable', 'hip', 'flat', 'spire', 'dome', 'stepped', 'broken', 'hide', 'leaf', 'crystal', 'slab', 'onion', 'steep'] as const;
export type Roof = (typeof ROOFS)[number];
export type BlockRoof = Exclude<Roof, 'mixed'>;

/**
 * town: houses, halls and keeps; undead: crypts, spires and ziggurats, that rise in soul light
 * rather than inside scaffolding, and smoke ghostly; orc: hide tents and spiked forts behind
 * palisades, smoking black; elf: slender halls under leaves and domes, overgrown with vines;
 * crystal: gold shells under domes and floating crystals, lit by strips of light; dwarf: squat,
 * heavy-doored stone set into rock, lit by forges; desert: sandstone under flat roofs and onion
 * domes, with awnings; nordic: steep wooden roofs under snow, dragon heads at the gables; demon:
 * black spires over ground cracked with lava, rocks floating around.
 */
export const STYLES = ['town', 'undead', 'orc', 'elf', 'crystal', 'dwarf', 'desert', 'nordic', 'demon'] as const;
export type Style = (typeof STYLES)[number];

export const WALL_RAMPS: RampName[] = ['bone', 'paleSkin', 'fur', 'wood', 'tawny', 'leather', 'rotSkin', 'blackSteel', 'hair', 'rust', 'silver', 'gold', 'darkRed', 'brick', 'slate', 'plum', 'scales', 'verdigris', 'dark'];
/** Plinth, corner posts, beams, window frames and chimneys. */
export const TRIM_RAMPS: RampName[] = ['wood', 'hair', 'leather', 'fur', 'dark', 'bone', 'blackSteel', 'rust', 'gold', 'verdigris', 'silver', 'blue', 'slate', 'tawny'];
export const ROOF_RAMPS: RampName[] = ['red', 'team', 'tawny', 'dark', 'wood', 'scales', 'blue', 'fur', 'purple', 'blackSteel', 'leather', 'green', 'verdigris', 'gold', 'silver', 'hair'];
/** What shines through the windows; these ramps glow. */
export const LIGHT_RAMPS: RampName[] = MAGIC_RAMPS;

/** No presets: the seed lays out the blocks, and these steer it. */
export interface BuildingParams {
  seed: number;
  style: Style;
  /** Overall scale. */
  size: number;
  /** How many blocks it tries to put together; fewer when they don't fit. */
  blocks: number;
  /** Storeys of the main block; annexes are lower, towers taller. */
  floors: number;
  roof: Roof;
  /** 0-1: how many of the places a window could go get one. */
  windows: number;
  chimneys: boolean;
  /** A team-coloured flag on the tallest roof. */
  banner: boolean;
  walls: RampName;
  trim: RampName;
  roofColor: RampName;
  light: RampName;
  /** Spikes on the corners, along ridges and on peaks. */
  spikes: boolean;
  /** A band of skulls under the eaves, and bone tusks arching over the door. */
  bones: boolean;
  /** Headstones on the ground around it. */
  graves: boolean;
  /** Columns and a lintel framing the door. */
  portico: boolean;
  /** A ring of sharpened stakes around it. */
  palisade: boolean;
  /** Vines climbing the walls. */
  vines: boolean;
  /** Obelisks around it, a crystal floating over each. */
  pylons: boolean;
  /** Boulders heaped against its back and sides. */
  rocks: boolean;
  /** Cloth awnings over the door and ground-floor windows. */
  awnings: boolean;
  /** Carved dragon heads at the ends of gable ridges. */
  dragons: boolean;
  /** Snow lying on the roofs. */
  snow: boolean;
  /** Glowing cracks in the ground around it and up its walls. */
  lava: boolean;
  /** Chunks of rock floating around it. */
  chunks: boolean;
  /** A band of the team colour on every roof, whatever the roof's own colour, to tell whose it is. */
  teamRoof: boolean;
}

export const MAX_FLOORS = 4;

/** Wall faces by the way they face: S is +Z, toward the camera in the S column; E is +X. */
export type Side = 'N' | 'E' | 'S' | 'W';
export const SIDES: Side[] = ['N', 'E', 'S', 'W'];
/** Outward normal of each face, [x, z]. */
export const NORMALS: Record<Side, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

/** A window or door, on a block's wall. */
export interface Opening {
  side: Side;
  /** Offset along the wall from its middle, toward +X (N and S walls) or +Z (E and W). */
  along: number;
  /** Height of its bottom above the ground. */
  y: number;
}

/** A box of storeys under a roof; positions are relative to the building's origin. */
export interface Block {
  x: number;
  z: number;
  /** Footprint along X and Z. */
  w: number;
  d: number;
  floors: number;
  /** Top of the walls. */
  height: number;
  roof: BlockRoof;
  /** How far the roof rises above the walls; for flat roofs, the parapet. */
  rise: number;
  tower: boolean;
  /** The block it was built against; -1 for the main one. */
  parent: number;
  windows: Opening[];
  /** Where a chimney stands through the roof, relative to the block's middle; none when absent. */
  chimney?: [number, number];
}

export interface Layout {
  blocks: Block[];
  /** The front door, on the main block. */
  door: Opening;
  /** The block whose roof carries the banner. */
  bannerOn: number;
  /** Storey height, and the sizes of windows and the door. */
  floorH: number;
  window: [w: number, h: number];
  doorSize: [w: number, h: number];
  /** Headstones: where they stand, and which way they face, in degrees. */
  graves: [x: number, z: number, turn: number][];
  /** Stakes of the palisade, and how tall each is. */
  palisade: [x: number, z: number, h: number][];
  /** Obelisks: where they stand. */
  pylons: [x: number, z: number][];
  /** Boulders: where they lie, and their radius. */
  rocks: [x: number, z: number, r: number][];
}

/** Window width and height per unit of size: small and square for orcs, tall for elves, strips of light for crystal. */
const WINDOW_SIZES: Record<Style, [number, number]> = {
  town: [0.3, 0.42],
  undead: [0.3, 0.42],
  orc: [0.26, 0.26],
  elf: [0.22, 0.55],
  crystal: [0.5, 0.13],
  dwarf: [0.22, 0.24],
  desert: [0.22, 0.4],
  nordic: [0.24, 0.32],
  demon: [0.13, 0.55],
};

/** Storey height per unit of size, in world units: a door just shorter than a unit on foot. */
const FLOOR = 1.05;
/** Dwarves build low. */
const floorOf = (style: Style) => (style === 'dwarf' ? 0.88 : FLOOR);
/** How far the footprint reaches from the middle, per unit of size, so it fits a 128 px frame. */
const REACH = 2.2;
const WINDOW_SPACING = 0.75;

/**
 * Lays out the blocks for the seed: a main block, then annexes and towers built flush against
 * blocks already placed, none overlapping, all within reach of the middle. Drawn from its own
 * random stream and in a fixed order, so colours never move a block, and more blocks only adds
 * to the ones already there.
 */
export function buildingLayout(p: BuildingParams): Layout {
  const S = p.size;
  const rng = mulberry32((p.seed ^ 0x5bd1e995) >>> 0);
  const floors = clampInt(p.floors, 1, MAX_FLOORS);
  const floorH = floorOf(p.style) * S;
  const blocks: Block[] = [];

  const main = makeBlock(rng, p, {
    x: 0,
    z: 0,
    w: range(rng, 2.0, 2.9) * S,
    d: range(rng, 1.6, 2.3) * S,
    floors,
    tower: false,
    parent: -1,
  });
  blocks.push(main);

  for (let i = 1; i < clampInt(p.blocks, 1, 5); i++) {
    // eight draws per try whatever it makes of them, so params that change how a try turns
    // out (storeys, roofs) don't shift the draws after it
    for (let attempt = 0; attempt < 8; attempt++) {
      const draws = Array.from({ length: 8 }, rng);
      const block = attach(draws, p, blocks, floors);
      if (block && fits(block, blocks, REACH * S)) {
        blocks.push(makeBlock(rng, p, block));
        break;
      }
    }
  }

  // centre the footprint on the origin
  const [minX, maxX, minZ, maxZ] = extent(blocks);
  const [cx, cz] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  for (const b of blocks) {
    b.x -= cx;
    b.z -= cz;
  }

  const [ww, wh] = WINDOW_SIZES[p.style] ?? WINDOW_SIZES.town;
  const window: [number, number] = [ww * S, wh * S];
  const doorSize: [number, number] = p.style === 'dwarf' ? [0.72 * S, 0.7 * S] : [0.55 * S, 0.85 * S];
  const door = placeDoor(blocks, doorSize[0]);
  blocks.forEach((b, i) => (b.windows = placeWindows(p, blocks, i, floorH, window, door)));
  const bannerOn = blocks.reduce((best, b, i) => (b.height + b.rise > blocks[best].height + blocks[best].rise ? i : best), 0);
  return {
    blocks,
    door,
    bannerOn,
    floorH,
    window,
    doorSize,
    graves: p.graves ? placeGraves(p, blocks, door) : [],
    palisade: p.palisade ? placePalisade(p, blocks, door) : [],
    pylons: p.pylons ? placePylons(p, blocks, door) : [],
    rocks: p.rocks ? placeRocks(p, blocks, door) : [],
  };
}

/** Where the front door is, on the ground, in the building's frame. */
function doorPoint(blocks: Block[], door: Opening): [number, number] {
  const main = blocks[0];
  const [nx, nz] = NORMALS[door.side];
  return [main.x + nx * (main.w / 2) + (nx === 0 ? door.along : 0), main.z + nz * (main.d / 2) + (nz === 0 ? door.along : 0)];
}

/** Clear of every block by `margin`, and of the door's way out. */
function clearGround(x: number, z: number, blocks: Block[], margin: number, doorAt: [number, number], doorGap: number): boolean {
  if (blocks.some((b) => Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin)) return false;
  return Math.hypot(x - doorAt[0], z - doorAt[1]) >= doorGap;
}

/** Stakes close together on a ring around the footprint, a gap left before the door. */
function placePalisade(p: BuildingParams, blocks: Block[], door: Opening): [number, number, number][] {
  const S = p.size;
  const doorAt = doorPoint(blocks, door);
  const r = 2.6 * S;
  const n = 44;
  const out: [number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI;
    const [x, z] = [r * Math.sin(a), r * Math.cos(a)];
    if (!clearGround(x, z, blocks, 0.25 * S, doorAt, 1.2 * S)) continue;
    out.push([x, z, (0.5 + 0.2 * hash01(p.seed, 51, k)) * S]);
  }
  return out;
}

/** Two to four obelisks on the ground around it, spread out. */
function placePylons(p: BuildingParams, blocks: Block[], door: Opening): [number, number][] {
  const S = p.size;
  const doorAt = doorPoint(blocks, door);
  const r = 2.4 * S;
  const n = 12;
  const out: [number, number][] = [];
  const start = Math.floor(hash01(p.seed, 61) * n);
  for (let j = 0; j < n && out.length < 4; j++) {
    const k = (start + j) % n;
    const a = (k / n) * 2 * Math.PI;
    const [x, z] = [r * Math.sin(a), r * Math.cos(a)];
    if (!clearGround(x, z, blocks, 0.3 * S, doorAt, 1.1 * S)) continue;
    if (out.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 1.6 * S)) continue;
    out.push([x, z]);
  }
  return out;
}

/** Boulders against every wall but where the door looks out, bigger toward the back. */
function placeRocks(p: BuildingParams, blocks: Block[], door: Opening): [number, number, number][] {
  const S = p.size;
  const doorAt = doorPoint(blocks, door);
  const out: [number, number, number][] = [];
  blocks.forEach((b, i) => {
    for (const [s, side] of SIDES.entries()) {
      if (side === 'S') continue;
      const [nx, nz] = NORMALS[side];
      const len = nx !== 0 ? b.d : b.w;
      for (let k = 0; k < 3; k++) {
        const along = (k - 1) * 0.36 * len;
        if (hash01(p.seed, 91, i, s, k) >= (side === 'N' ? 0.9 : 0.6) || covered(blocks, i, side, along, 0.1)) continue;
        const r = (0.22 + 0.22 * hash01(p.seed, 92, i, s, k) + (side === 'N' ? 0.12 : 0)) * S;
        const x = b.x + nx * (b.w / 2 + 0.3 * r) + (nx === 0 ? along : 0);
        const z = b.z + nz * (b.d / 2 + 0.3 * r) + (nz === 0 ? along : 0);
        // kept in close enough to stay in the frame
        if (Math.hypot(x - doorAt[0], z - doorAt[1]) >= 1.1 * S && Math.hypot(x, z) + r <= 2.9 * S) out.push([x, z, r]);
      }
    }
  });
  return out;
}

/** Grave spots on two rings around the footprint, kept by a hash, clear of the blocks and the door. */
function placeGraves(p: BuildingParams, blocks: Block[], door: Opening): [number, number, number][] {
  const S = p.size;
  const main = blocks[0];
  const [nx, nz] = NORMALS[door.side];
  const doorAt = [main.x + nx * (main.w / 2) + (nx === 0 ? door.along : 0), main.z + nz * (main.d / 2) + (nz === 0 ? door.along : 0)];
  const out: [number, number, number][] = [];
  const margin = 0.35 * S;
  for (const [ring, r] of [2.3 * S, 2.7 * S].entries()) {
    const n = 20;
    for (let k = 0; k < n && out.length < 9; k++) {
      const a = ((k + 0.5 * ring) / n) * 2 * Math.PI;
      const [x, z] = [r * Math.sin(a), r * Math.cos(a)];
      if (hash01(p.seed, 31, ring, k) >= 0.45) continue;
      if (blocks.some((b) => Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin)) continue;
      if (Math.hypot(x - doorAt[0], z - doorAt[1]) < 1.1 * S) continue;
      if (out.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < 0.5 * S)) continue;
      // facing out, give or take
      out.push([x, z, (a * 180) / Math.PI + 30 * (hash01(p.seed, 32, ring, k) - 0.5)]);
    }
  }
  return out;
}

type Draft = Pick<Block, 'x' | 'z' | 'w' | 'd' | 'floors' | 'tower' | 'parent'>;

/** Roof and chimney for a placed block; always the same draws, whatever the params. */
function makeBlock(rng: Rng, p: BuildingParams, b: Draft): Block {
  const [roofDraw, chimneyDraw, alongDraw, sideDraw] = [rng(), rng(), rng(), rng()];
  const S = p.size;
  const roof = p.roof === 'mixed' ? mixedRoof(p.style, b.tower, roofDraw) : p.roof;
  const span = Math.min(b.w, b.d);
  const rise = roofRise(roof, span, b.tower, S);
  const block: Block = { ...b, height: b.floors * floorOf(p.style) * S, roof, rise, windows: [] };
  // the main block always smokes; others now and then
  if (p.chimneys && CHIMNEY_ROOFS.includes(roof) && !b.tower && (b.parent < 0 || chimneyDraw < 0.4)) {
    const along = (alongDraw < 0.5 ? -1 : 1) * 0.28;
    const off = (sideDraw - 0.5) * 0.2;
    // along the ridge, or off the middle of a hip roof
    block.chimney = b.w >= b.d ? [along * b.w, off * b.d] : [off * b.w, along * b.d];
  }
  return block;
}

/** Roofs a chimney goes through. */
const CHIMNEY_ROOFS: BlockRoof[] = ['gable', 'hip', 'broken', 'hide', 'slab', 'steep'];

/** Each style's roofs for `mixed`, with their odds: for towers, and for the rest. */
const MIXED_ROOFS: Record<Style, [tower: [BlockRoof, number][], other: [BlockRoof, number][]]> = {
  town: [[['hip', 0.55], ['flat', 0.45]], [['gable', 0.55], ['hip', 0.3], ['flat', 0.15]]],
  undead: [[['spire', 0.7], ['flat', 0.3]], [['stepped', 0.3], ['broken', 0.25], ['flat', 0.2], ['spire', 0.15], ['dome', 0.1]]],
  orc: [[['flat', 0.6], ['hide', 0.4]], [['hide', 0.55], ['flat', 0.3], ['broken', 0.15]]],
  elf: [[['spire', 0.6], ['leaf', 0.4]], [['leaf', 0.45], ['dome', 0.25], ['spire', 0.15], ['hip', 0.15]]],
  crystal: [[['crystal', 0.6], ['dome', 0.4]], [['dome', 0.4], ['crystal', 0.35], ['flat', 0.25]]],
  dwarf: [[['slab', 0.6], ['flat', 0.4]], [['slab', 0.6], ['flat', 0.2], ['gable', 0.2]]],
  desert: [[['onion', 0.7], ['flat', 0.3]], [['flat', 0.7], ['onion', 0.2], ['dome', 0.1]]],
  nordic: [[['steep', 0.6], ['hip', 0.4]], [['steep', 0.85], ['hip', 0.15]]],
  demon: [[['spire', 0.85], ['flat', 0.15]], [['spire', 0.5], ['stepped', 0.25], ['flat', 0.25]]],
};

function mixedRoof(style: Style, tower: boolean, draw: number): BlockRoof {
  const odds = (MIXED_ROOFS[style] ?? MIXED_ROOFS.town)[tower ? 0 : 1];
  let acc = 0;
  for (const [roof, odd] of odds) if (draw < (acc += odd)) return roof;
  return odds[odds.length - 1][0];
}

/** How far a roof rises above the walls. */
function roofRise(roof: BlockRoof, span: number, tower: boolean, S: number): number {
  switch (roof) {
    case 'flat':
      return 0.25 * S;
    case 'gable':
    case 'broken':
      return 0.5 * span;
    case 'spire':
      return Math.min((tower ? 1.6 : 1.1) * span, 1.6 * S);
    case 'dome':
      return Math.min(0.5 * span, 1.0 * S);
    case 'stepped':
      return Math.min(0.35 * span, 0.65 * S);
    case 'hip':
      return tower ? Math.min(1.1 * span, 1.3 * S) : 0.55 * span;
    case 'hide':
      return Math.min(0.75 * span, 1.25 * S);
    case 'leaf':
      return Math.min(0.6 * span, 1.0 * S);
    case 'crystal':
      return Math.min((tower ? 1.0 : 0.7) * span, 1.15 * S);
    case 'slab':
      return Math.min(0.35 * span, 0.6 * S);
    case 'onion':
      return Math.min(0.9 * span, 1.15 * S);
    case 'steep':
      return Math.min(0.85 * span, 1.4 * S);
  }
}

/** A new block against a side of one already placed, from 8 random draws; null if there's no room. */
function attach(draws: number[], p: BuildingParams, blocks: Block[], floors: number): Draft | null {
  const [whichDraw, sideDraw, towerDraw, wDraw, dDraw, offDraw, floorsDraw, cornerDraw] = draws;
  const S = p.size;
  const parentIdx = Math.floor(whichDraw * blocks.length);
  const parent = blocks[parentIdx];
  // the main block's front stays clear for its door
  const sides = parentIdx === 0 ? SIDES.filter((s) => s !== 'S') : SIDES;
  const side = sides[Math.floor(sideDraw * sides.length)];
  const tower = towerDraw < 0.3;
  const [nx, nz] = NORMALS[side];
  // the wall it's built against runs along `wallLen`; the new block reaches `depth` out from it
  const wallLen = nx !== 0 ? parent.d : parent.w;
  let along: number;
  let depth: number;
  if (tower) {
    const t = (1.0 + 0.35 * wDraw) * S;
    if (t > wallLen + 0.4 * S) return null;
    along = t;
    depth = t;
  } else {
    along = Math.min(wallLen, (1.1 + 0.9 * wDraw) * S);
    depth = (1.0 + 0.9 * dDraw) * S;
  }
  // towers stand at a corner of the wall, annexes anywhere along it
  const slack = (wallLen - along) / 2;
  const offset = tower ? (cornerDraw < 0.5 ? -1 : 1) * slack : (2 * offDraw - 1) * Math.max(0, slack);
  const blockFloors = tower ? Math.min(MAX_FLOORS, Math.max(floors, parent.floors) + 1) : 1 + Math.floor(floorsDraw * Math.min(floors, parent.floors));
  const [w, d] = nx !== 0 ? [depth, along] : [along, depth];
  const x = parent.x + nx * (parent.w / 2 + w / 2) + (nx === 0 ? offset : 0);
  const z = parent.z + nz * (parent.d / 2 + d / 2) + (nz === 0 ? offset : 0);
  return { x, z, w, d, floors: blockFloors, tower, parent: parentIdx };
}

/** Clear of every other block (touching is fine), and the whole footprint within `reach` of its middle. */
function fits(b: Draft, blocks: Block[], reach: number): boolean {
  const eps = 0.01;
  for (const o of blocks) {
    if (Math.abs(b.x - o.x) < (b.w + o.w) / 2 - eps && Math.abs(b.z - o.z) < (b.d + o.d) / 2 - eps) return false;
  }
  const [minX, maxX, minZ, maxZ] = extent([...blocks, b]);
  return maxX - minX <= 2 * reach && maxZ - minZ <= 2 * reach;
}

function extent(blocks: Pick<Block, 'x' | 'z' | 'w' | 'd'>[]): [number, number, number, number] {
  return [
    Math.min(...blocks.map((b) => b.x - b.w / 2)),
    Math.max(...blocks.map((b) => b.x + b.w / 2)),
    Math.min(...blocks.map((b) => b.z - b.d / 2)),
    Math.max(...blocks.map((b) => b.z + b.d / 2)),
  ];
}

/** The block (other than `self`) built against the wall at this point, and as high as `y`; covered walls get no openings. */
export function covered(blocks: Block[], self: number, side: Side, along: number, y: number): boolean {
  const b = blocks[self];
  const [nx, nz] = NORMALS[side];
  const out = 0.05;
  const px = b.x + nx * (b.w / 2 + out) + (nx === 0 ? along : 0);
  const pz = b.z + nz * (b.d / 2 + out) + (nz === 0 ? along : 0);
  return blocks.some(
    (o, i) => i !== self && Math.abs(px - o.x) < o.w / 2 && Math.abs(pz - o.z) < o.d / 2 && y < o.height + o.rise,
  );
}

/** On the main block's front, as near the middle as it's clear; failing that, another wall. */
function placeDoor(blocks: Block[], width: number): Opening {
  const main = blocks[0];
  for (const side of ['S', 'E', 'W', 'N'] as Side[]) {
    const len = NORMALS[side][0] !== 0 ? main.d : main.w;
    for (const f of [0, -0.25, 0.25, -0.4, 0.4]) {
      const along = f * (len - width);
      if (!covered(blocks, 0, side, along - width / 2, 0.1) && !covered(blocks, 0, side, along + width / 2, 0.1)) return { side, along, y: 0 };
    }
  }
  return { side: 'S', along: 0, y: 0 };
}

/**
 * Evenly spaced along each storey of each wall; each spot is kept by a hash of where it is, so
 * the windows slider adds and removes windows without moving the rest. None where another block
 * covers the wall, or where the door is.
 */
function placeWindows(p: BuildingParams, blocks: Block[], i: number, floorH: number, [ww, wh]: [number, number], door: Opening): Opening[] {
  const b = blocks[i];
  const out: Opening[] = [];
  for (const side of SIDES) {
    const len = NORMALS[side][0] !== 0 ? b.d : b.w;
    const slots = Math.max(1, Math.floor((len - 0.3 * p.size) / (WINDOW_SPACING * p.size)));
    for (let f = 0; f < b.floors; f++) {
      const y = f * floorH + 0.42 * floorH;
      for (let s = 0; s < slots; s++) {
        const along = (s - (slots - 1) / 2) * (len / slots);
        if (hash01(p.seed, i, SIDES.indexOf(side), f, s) >= p.windows) continue;
        if (i === 0 && f === 0 && side === door.side && Math.abs(along - door.along) < 0.75 * p.size) continue;
        if (covered(blocks, i, side, along - ww / 2, y + wh) || covered(blocks, i, side, along + ww / 2, y + wh)) continue;
        out.push({ side, along, y });
      }
    }
  }
  return out;
}

/** A repeatable number in [0, 1) for a tuple of integers. */
export function hash01(...ints: number[]): number {
  let h = 0x811c9dc5;
  for (const n of ints) h = Math.imul(h ^ (n | 0), 0x01000193) ^ (h >>> 13);
  return mulberry32(h >>> 0)();
}

export const DEFAULT_BUILDING: BuildingParams = {
  seed: 1,
  style: 'town',
  size: 1,
  blocks: 3,
  floors: 2,
  roof: 'mixed',
  windows: 0.6,
  chimneys: true,
  banner: true,
  walls: 'bone',
  trim: 'wood',
  roofColor: 'red',
  light: 'holy',
  spikes: false,
  bones: false,
  graves: false,
  portico: false,
  palisade: false,
  vines: false,
  pylons: false,
  rocks: false,
  awnings: false,
  dragons: false,
  snow: false,
  lava: false,
  chunks: false,
  teamRoof: true,
};

/** What a style brings when it's picked: its colours, and the odds of each trimming. */
interface StyleLook {
  walls: RampName[];
  trim: RampName[];
  roofs: RampName[];
  lights: RampName[];
  odds: Partial<Record<'spikes' | 'bones' | 'graves' | 'portico' | 'palisade' | 'vines' | 'pylons' | 'rocks' | 'awnings' | 'dragons' | 'snow' | 'lava' | 'chunks', number>>;
}

const LOOKS: Record<Exclude<Style, 'town'>, StyleLook> = {
  undead: {
    walls: ['bone', 'fur', 'rotSkin', 'blackSteel', 'paleSkin'],
    trim: ['dark', 'blackSteel', 'bone', 'fur'],
    roofs: ['purple', 'dark', 'blackSteel', 'scales', 'fur', 'team'],
    lights: ['venom', 'venom', 'arcane', 'arcane', 'fire'],
    odds: { spikes: 0.6, bones: 0.6, graves: 0.5, portico: 0.4 },
  },
  orc: {
    walls: ['leather', 'hair', 'wood', 'rust'],
    trim: ['rust', 'blackSteel', 'bone', 'dark'],
    roofs: ['leather', 'tawny', 'fur', 'hair', 'red'],
    lights: ['fire', 'fire', 'fire', 'venom'],
    odds: { spikes: 0.7, bones: 0.5, palisade: 0.6 },
  },
  elf: {
    walls: ['bone', 'paleSkin', 'wood', 'silver'],
    trim: ['gold', 'verdigris', 'wood', 'silver'],
    roofs: ['green', 'verdigris', 'scales', 'blue'],
    lights: ['holy', 'holy', 'arcane', 'venom'],
    odds: { vines: 0.7, portico: 0.5 },
  },
  crystal: {
    walls: ['gold', 'silver', 'bone'],
    trim: ['blue', 'gold', 'dark', 'silver'],
    roofs: ['gold', 'blue', 'silver', 'purple'],
    lights: ['arcane', 'arcane', 'holy', 'venom'],
    odds: { pylons: 0.7, portico: 0.3 },
  },
  dwarf: {
    walls: ['fur', 'silver', 'blackSteel', 'rust'],
    trim: ['dark', 'blackSteel', 'gold', 'rust'],
    roofs: ['fur', 'blackSteel', 'hair', 'verdigris'],
    lights: ['fire'],
    odds: { rocks: 0.95, portico: 0.4, spikes: 0.15 },
  },
  desert: {
    walls: ['tawny', 'bone', 'tawny', 'paleSkin'],
    trim: ['wood', 'rust', 'gold', 'leather'],
    roofs: ['gold', 'blue', 'verdigris', 'red', 'team'],
    lights: ['fire', 'holy', 'holy'],
    odds: { awnings: 0.9, portico: 0.3 },
  },
  nordic: {
    walls: ['wood', 'leather', 'hair'],
    trim: ['hair', 'dark', 'gold'],
    roofs: ['leather', 'hair', 'wood', 'blue', 'red'],
    lights: ['fire', 'fire', 'holy'],
    odds: { dragons: 0.9, snow: 0.8, palisade: 0.2 },
  },
  demon: {
    walls: ['blackSteel', 'dark', 'blackSteel'],
    trim: ['dark', 'rust', 'red'],
    roofs: ['blackSteel', 'dark'],
    lights: ['fire'],
    odds: { lava: 0.95, chunks: 0.85, spikes: 0.8, bones: 0.3 },
  },
};

const NO_TRIMMINGS = { spikes: false, bones: false, graves: false, portico: false, palisade: false, vines: false, pylons: false, rocks: false, awnings: false, dragons: false, snow: false, lava: false, chunks: false };

/**
 * The colours and trimmings of a style, for the seed: what a building of that style looks like
 * when it's first picked. Drawn from their own stream, so a style looks the same for a seed
 * however it was reached. Roofs go back to what the style mixes.
 */
export function styleBuilding(p: BuildingParams, style: Style): BuildingParams {
  const rng = mulberry32((p.seed ^ 0x2c1b3c6d) >>> 0);
  if (style === 'town') {
    const town = randomBuilding(p.seed);
    const { walls, trim, roofColor, light } = town.style === 'town' ? town : townColours(rng);
    const portico = town.style === 'town' ? town.portico : rng() < 0.15;
    const roof = town.style === 'town' ? town.roof : 'mixed';
    return { ...p, ...NO_TRIMMINGS, style, roof, walls, trim, roofColor, light, portico };
  }
  const look = LOOKS[style];
  const walls = pick(rng, look.walls);
  const out: BuildingParams = {
    ...p,
    ...NO_TRIMMINGS,
    style,
    roof: 'mixed',
    walls,
    trim: pick(rng, look.trim.filter((r) => r !== walls)),
    roofColor: pick(rng, look.roofs),
    light: pick(rng, look.lights),
  };
  // a draw for every trimming whatever the style, so each keeps its own
  for (const key of Object.keys(NO_TRIMMINGS) as (keyof typeof NO_TRIMMINGS)[]) {
    const draw = rng();
    out[key] = draw < (look.odds[key] ?? 0);
  }
  return out;
}

function townColours(rng: Rng): Pick<BuildingParams, 'walls' | 'trim' | 'roofColor' | 'light'> {
  const walls = pick(rng, WALL_RAMPS.slice(0, 6));
  return {
    walls,
    trim: pick(rng, TRIM_RAMPS.slice(0, 6).filter((r) => r !== walls)),
    roofColor: pick(rng, ROOF_RAMPS.slice(0, 8)),
    light: pick(rng, ['holy', 'holy', 'fire', 'fire', 'arcane', 'venom'] as RampName[]),
  };
}

/** Everything from the seed: knobs and colours (the layout then comes from the seed too). */
export function randomBuilding(seed: number): BuildingParams {
  const rng = mulberry32(seed);
  // the town pools as they were, so a seed keeps the house it always had
  const walls = pick(rng, WALL_RAMPS.slice(0, 6));
  const town: BuildingParams = {
    seed,
    style: 'town',
    size: round2(range(rng, 0.9, 1.05)),
    blocks: pick(rng, [1, 2, 2, 3, 3, 4, 5]),
    floors: pick(rng, [1, 1, 2, 2, 2, 3, 4]),
    roof: rng() < 0.7 ? 'mixed' : pick(rng, ['gable', 'hip', 'flat'] as Roof[]),
    windows: round2(range(rng, 0.35, 0.9)),
    chimneys: rng() < 0.75,
    banner: rng() < 0.6,
    walls,
    // trim that stands out from the walls
    trim: pick(rng, TRIM_RAMPS.slice(0, 6).filter((r) => r !== walls)),
    roofColor: pick(rng, ROOF_RAMPS.slice(0, 8)),
    light: pick(rng, ['holy', 'holy', 'fire', 'fire', 'arcane', 'venom'] as RampName[]),
    spikes: false,
    bones: false,
    graves: false,
    portico: false,
    palisade: false,
    vines: false,
    pylons: false,
    rocks: false,
    awnings: false,
    dragons: false,
    snow: false,
    lava: false,
    chunks: false,
    teamRoof: true,
  };
  // drawn after the rest, so the town houses are as they were
  const styleDraw = rng();
  town.portico = rng() < 0.15;
  const style: Style = styleDraw < 0.22 ? 'undead' : styleDraw < 0.36 ? 'orc' : styleDraw < 0.5 ? 'elf' : styleDraw < 0.6 ? 'crystal' : styleDraw < 0.65 ? 'dwarf' : styleDraw < 0.7 ? 'desert' : styleDraw < 0.75 ? 'nordic' : styleDraw < 0.8 ? 'demon' : 'town';
  return style === 'town' ? town : styleBuilding(town, style);
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
