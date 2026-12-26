import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, Object3D, OctahedronGeometry } from 'three';
import type { TowerPose } from '../anim/types';
import type { DecayRecipe } from '../render/decay';
import type { MaterialLibrary } from '../render/materials';
import type { RampName } from '../render/palette';
import { hash01 } from './building-params';
import { applyPose, buildHumanoid, disposeHumanoid, type Humanoid } from './humanoid';
import { disposeTree, PartBuilder } from './parts';
import { crewParams, engineParams, towerDims, type TowerDims, type TowerParams, type TowerStyle } from './tower-params';
import { buildWeaponRig, poseWeapon, type WeaponRig } from './vehicle';
import { vehicleDims } from './vehicle-params';

const DEG = Math.PI / 180;

/** How far the shaft leans once it has fallen, in degrees. */
const LEAN = 12;
/** Height of the wall around the platform. */
const PARAPET = 0.32;
/** Room under the roof: high enough that its eaves, seen from above, don't hide the crew's heads. */
const HEADROOM = 2.6;

/** The crystal or fire on top, and the shot it lets fly. */
interface MagicRig {
  pose: (power: number, charge: number, phase: number) => void;
  /** The bolt or fireball leaving, along +Z. */
  shot: Group;
  /** Height above the platform the shot leaves from. */
  y: number;
}

export interface Tower {
  /** Tower origin: on the ground under its middle, aiming toward +Z. */
  root: Group;
  /** Child of root that jolts when the tower is hit. */
  body: Group;
  /** The tower itself: turned back against the root if only the top is to turn. Mirror-symmetric, as west-facing sprites are flipped. */
  base: Group;
  /** Pivots on the front of the foot, so the shaft leans as it falls without sinking into the ground. */
  lean: Group;
  /** Scaled in height as it rises and crumbles. */
  shaft: Group;
  /** Rides on top of the shaft: floor, parapet, roof. */
  platform: Group;
  /** What aims, on the platform: the crew, engine or magic. */
  turret: Group;
  crew: Humanoid | null;
  engine: WeaponRig | null;
  magic: MagicRig | null;
  /** Doors, windows and cloths on the shaft with the height of their top, shown once it reaches them. */
  fittings: { obj: Object3D; top: number }[];
  lights: Mesh[];
  flag: Group | null;
  foundation: Group;
  scaffold: Group;
  stakes: Group | null;
  /** Chunks of the heap it falls into, and how high up it each lies. */
  rubble: { mesh: Mesh; r: number; up: number }[];
  dims: TowerDims;
  /** Height above the ground its shots leave from. */
  shotHeight: number;
  fixedBase: boolean;
  size: number;
}

type V3 = [number, number, number];

function group(parent: Object3D, name: string, pos: V3 = [0, 0, 0], turn = 0): Group {
  const g = new Group();
  g.name = name;
  g.position.set(...pos);
  g.rotation.y = turn * DEG;
  parent.add(g);
  return g;
}

/** A round part with `n` sides, one of its flats facing front; `top` and `bottom` are the distances to the flats. */
function prism(b: PartBuilder, parent: Object3D, ramp: RampName, n: number, top: number, bottom: number, h: number, y: number): Mesh {
  const k = 1 / Math.cos(Math.PI / n);
  return b.mesh(parent, new CylinderGeometry(top * k, bottom * k, h, n).rotateY(Math.PI / n), ramp, [0, y + h / 2, 0]);
}

/** A beam from one point to another. */
function beam(b: PartBuilder, parent: Object3D, ramp: RampName, t: number, from: V3, to: V3): Mesh {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const m = b.box(parent, ramp, [t, t, Math.hypot(dx, dy, dz)], [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]);
  m.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ');
  return m;
}

/** A spike standing at `at`, leaning `tilt` degrees out from the middle (in, if negative), on the side `turn` faces. */
function spike(b: PartBuilder, parent: Object3D, ramp: RampName, r: number, h: number, dist: number, y: number, turn: number, tilt: number): void {
  const g = group(parent, 'spike', [Math.sin(turn * DEG) * dist, y, Math.cos(turn * DEG) * dist], turn);
  b.mesh(g, new ConeGeometry(r, h, 5).translate(0, h / 2, 0), ramp, [0, 0, 0], [tilt, 0, 0]);
}

export function buildTower(p: TowerParams, mats: MaterialLibrary): Tower {
  const b = new PartBuilder(mats);
  const d = towerDims(p);
  const S = p.size;
  const { height: H, foot, deck } = d;

  const root = new Group();
  root.name = 'tower';
  const body = group(root, 'body');
  const base = group(body, 'base');
  const lean = group(base, 'lean', [0, 0, foot]);
  const content = group(lean, 'content', [0, 0, -foot]);
  const shaft = group(content, 'shaft');
  const platform = group(content, 'platform', [0, H, 0]);

  SHAFTS[p.style](b, shaft, p, d);
  PLATFORMS[p.style](b, platform, p, d);

  const crewP = crewParams(p);
  const engineP = engineParams(p);
  const roofed = p.roof && crewP !== null;
  if (roofed) buildRoof(b, platform, p);

  const fittings: Tower['fittings'] = [];
  const lights: Mesh[] = [];
  buildFittings(b, content, p, d, fittings, lights);

  let flag: Group | null = null;
  if (p.banner) {
    // on the roof's peak, or a pole at the back of the platform
    const pole = group(platform, 'pole', roofed ? [0, (HEADROOM + 0.65) * S, 0] : [0, 0, -0.85 * deck]);
    const h = (roofed ? 0.6 : 1.9) * S;
    b.cylinder(pole, 'wood', 0.035 * S, h, [0, h / 2, 0], [0, 0, 0], 6);
    flag = group(pole, 'flag', [0, h - 0.03 * S, 0]);
    b.box(flag, 'team', [0.04, 0.32 * S, 0.5 * S], [0, -0.16 * S, -0.26 * S]);
  }

  const turret = group(body, 'turret', [0, H, 0]);
  let crew: Humanoid | null = null;
  let engine: WeaponRig | null = null;
  let magic: MagicRig | null = null;
  let shotY = 1.1 * S;
  if (crewP) {
    crew = buildHumanoid(crewP, mats);
    crew.root.scale.setScalar(S);
    turret.add(crew.root);
  } else if (engineP) {
    // as long as the platform, so a cannon's muzzle clears the parapet
    const dims = { ...vehicleDims(engineP), length: (p.weapon === 'cannon' ? 2 : 1.9) * deck, deckY: 0 };
    engine = buildWeaponRig(b, turret, engineP, dims);
    shotY = 0.6 * S;
  } else {
    magic = p.weapon === 'flame' ? buildFire(b, turret, p) : buildCrystal(b, turret, p);
    shotY = magic.y;
  }

  const foundation = group(base, 'foundation');
  prism(b, foundation, p.style === 'elf' ? 'green' : 'hair', 8, foot + 0.2 * S, foot + 0.25 * S, 0.06 * S, 0);
  const scaffold = buildScaffold(b, base, p, d);
  const stakes = p.stakes ? buildStakes(b, base, p, d) : null;

  const timber = p.style === 'wood' || p.style === 'elf';
  // a heap: a ring of chunks round the foot, more inside it, and some on top
  const heap = [[9, 0.85, 0], [6, 0.45, 0.3], [2, 0.16, 0.62]].flatMap(([n, out, up], ring) => Array.from({ length: n }, (_, k) => ({ a: ((k + 0.5 * hash01(p.seed, 12, ring, k)) / n) * 2 * Math.PI, out, up, k: ring * 10 + k })));
  const rubble = heap.map(({ a, out, up, k }) => {
    const r = (0.24 + 0.18 * hash01(p.seed, 11, k)) * foot;
    const geo = timber ? new CylinderGeometry(0.4 * r, 0.4 * r, 3 * r, 5).rotateZ(Math.PI / 2) : new IcosahedronGeometry(r, 0);
    const ramp = k % 5 === 4 ? p.trim : k % 7 === 3 ? 'dark' : p.walls;
    const mesh = b.mesh(base, geo, ramp, [out * foot * Math.sin(a), 0, out * foot * Math.cos(a)], [0, 360 * hash01(p.seed, 14, k), 0]);
    mesh.name = 'rubble';
    return { mesh, r: timber ? 0.4 * r : r, up: up * foot * (timber ? 0.5 : 1) };
  });

  return { root, body, base, lean, shaft, platform, turret, crew, engine, magic, fittings, lights, flag, foundation, scaffold, stakes, rubble, dims: d, shotHeight: H + shotY, fixedBase: p.fixedBase, size: S };
}

// --- shafts: from the ground to the platform's floor --------------------------------

type PartFn = (b: PartBuilder, g: Group, p: TowerParams, d: TowerDims) => void;

const SHAFTS: Record<TowerStyle, PartFn> = {
  stone(b, g, p, { height: H, foot, neck, deck }) {
    const S = p.size;
    prism(b, g, p.walls, 8, neck, 0.95 * foot, H, 0);
    // a stepped plinth, a beam round the middle, and the top flaring out to carry the platform
    prism(b, g, p.walls, 8, foot, foot + 0.12 * S, 0.3 * S, 0);
    prism(b, g, p.trim, 8, neck + 0.08 * S, neck + 0.1 * S, 0.1 * S, 0.45 * H);
    prism(b, g, p.walls, 8, 0.96 * deck, neck, 0.42 * S, H - 0.42 * S);
    // buttresses at the back corners and the front ones
    for (const a of [45, 135, 225, 315]) {
      const c = group(g, 'buttress', [0, 0, 0], a);
      b.box(c, p.walls, [0.3 * S, 0.42 * H, 0.3 * S], [0, 0.21 * H, foot]);
      b.box(c, p.trim, [0.34 * S, 0.07 * S, 0.34 * S], [0, 0.42 * H, foot]);
    }
  },

  wood(b, g, p, { height: H, foot, neck }) {
    const S = p.size;
    const at = (y: number) => 0.9 * (foot + (neck - foot) * (y / H));
    const levels = [0.06 * H, 0.5 * H, 0.94 * H];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(b, g, p.walls, 0.17 * S, [sx * at(0), 0.02 * S, sz * at(0)], [sx * at(H), H, sz * at(H)]);
    for (const side of [0, 90, 180, 270]) {
      const f = group(g, 'side', [0, 0, 0], side);
      for (const y of levels.slice(1)) b.box(f, p.trim, [2 * at(y), 0.12 * S, 0.1 * S], [0, y, at(y)]);
      // braces crossing on each storey, but where the ladder is
      if (side === 0) continue;
      for (const [y0, y1] of [[levels[0], levels[1]], [levels[1], levels[2]]]) {
        for (const s of [-1, 1]) beam(b, f, p.trim, 0.09 * S, [s * at(y0), y0, at(y0)], [-s * at(y1), y1, at(y1)]);
      }
    }
    const [w, z0, z1] = [0.24 * S, at(0) + 0.25 * S, at(H) + 0.08 * S];
    for (const s of [-1, 1]) beam(b, g, p.walls, 0.08 * S, [s * w, 0.04 * S, z0], [s * w, H, z1]);
    const rungs = Math.round(H / (0.36 * S));
    for (let k = 1; k < rungs; k++) b.box(g, 'tawny', [2 * w, 0.07 * S, 0.07 * S], [0, (k / rungs) * H, z0 + (z1 - z0) * (k / rungs)]);
  },

  orc(b, g, p, { height: H, foot, neck, deck }) {
    const S = p.size;
    prism(b, g, p.walls, 6, neck, foot, H, 0);
    // logs up the corners, lashed with rope, and struts out to the platform
    for (let k = 0; k < 6; k++) {
      const a = (k + 0.5) * 60 * DEG;
      const c = 1 / Math.cos(Math.PI / 6);
      const [sx, cz] = [Math.sin(a) * c, Math.cos(a) * c];
      beam(b, g, 'wood', 0.17 * S, [sx * foot, 0.06 * S, cz * foot], [sx * neck, H, cz * neck]);
      beam(b, g, 'wood', 0.1 * S, [sx * neck, H - 0.6 * S, cz * neck], [sx * 0.85 * deck, H, cz * 0.85 * deck]);
    }
    const rope = (y: number) => foot + (neck - foot) * (y / H) + 0.05 * S;
    for (const f of [0.35, 0.72]) prism(b, g, 'hair', 6, rope(f * H), rope(f * H), 0.12 * S, f * H);
  },

  undead(b, g, p, { height: H, foot, neck, deck }) {
    const S = p.size;
    prism(b, g, p.walls, 4, neck, 0.9 * foot, H, 0);
    prism(b, g, p.trim, 4, foot, foot + 0.08 * S, 0.22 * S, 0);
    prism(b, g, p.walls, 4, 0.8 * deck, neck, 0.4 * S, H - 0.4 * S);
    // bones up the corners, and ribs wrapped round the front and sides
    for (const a of [45, 135, 225, 315]) {
      const [sx, cz] = [Math.sin(a * DEG) * Math.SQRT2, Math.cos(a * DEG) * Math.SQRT2];
      beam(b, g, p.trim, 0.13 * S, [sx * 0.9 * foot, 0.06 * S, cz * 0.9 * foot], [sx * neck, H - 0.3 * S, cz * neck]);
      spike(b, g, p.trim, 0.12 * S, 0.65 * S, 1.3 * foot, 0, a, 22);
    }
  },

  elf(b, g, p, { height: H, foot, neck, deck }) {
    const S = p.size;
    prism(b, g, p.walls, 8, neck, foot, H, 0);
    for (let k = 0; k < 8; k++) {
      // roots gripping the ground, boughs holding up the deck
      const a = (k + 0.5) * 45 * DEG;
      const [sx, cz] = [Math.sin(a), Math.cos(a)];
      beam(b, g, p.walls, 0.2 * S, [sx * (foot + 0.5 * S), 0.1 * S, cz * (foot + 0.5 * S)], [sx * 0.8 * foot, 0.6 * S, cz * 0.8 * foot]);
      beam(b, g, p.walls, 0.13 * S, [sx * neck * 0.8, H - 0.7 * S, cz * neck * 0.8], [sx * 0.9 * deck, H, cz * 0.9 * deck]);
      // leaves hanging under it
      const leaf = b.mesh(g, new IcosahedronGeometry((k % 2 ? 0.26 : 0.32) * S, 0), k % 2 ? 'scales' : 'green', [sx * 0.92 * deck, H - 0.12 * S, cz * 0.92 * deck]);
      leaf.scale.y = 0.8;
    }
  },
};

// --- platforms: the floor at the origin, a parapet round it ---------------------------

/** Battlements round `n` sides of the platform: a low wall, a merlon on each side. */
function battlements(b: PartBuilder, g: Group, p: TowerParams, n: number, r: number): void {
  const S = p.size;
  const t = 0.14 * S;
  const len = 2 * r * Math.tan(Math.PI / n);
  const merlons = n === 4 ? [-0.36, 0, 0.36] : [0];
  for (let k = 0; k < n; k++) {
    const f = group(g, 'parapet', [0, 0, 0], (k * 360) / n);
    b.box(f, p.walls, [len, 0.16 * S, t], [0, 0.08 * S, r - t / 2]);
    for (const m of merlons) b.box(f, p.walls, [(n === 4 ? 0.2 : 0.55) * len, PARAPET * S, t * 1.2], [m * len, (PARAPET * S) / 2, r - t / 2]);
  }
}

const PLATFORMS: Record<TowerStyle, PartFn> = {
  stone(b, g, p, { deck }) {
    prism(b, g, 'dark', 8, deck - 0.1 * p.size, deck - 0.1 * p.size, 0.04 * p.size, 0);
    battlements(b, g, p, 8, deck);
  },

  wood(b, g, p, { deck }) {
    const S = p.size;
    const r = 0.95 * deck;
    b.box(g, p.trim, [2 * r, 0.1 * S, 2 * r], [0, 0.01 * S, 0]);
    // boards round the edge
    for (let k = 0; k < 4; k++) {
      const f = group(g, 'parapet', [0, 0, 0], k * 90);
      for (const s of [-1, 1]) b.box(f, p.walls, [0.12 * S, (PARAPET + 0.1) * S, 0.12 * S], [s * (r - 0.06 * S), ((PARAPET + 0.1) * S) / 2, r - 0.06 * S]);
      b.box(f, p.walls, [2 * r, 0.2 * S, 0.07 * S], [0, 0.2 * S, r]);
    }
  },

  orc(b, g, p, { deck }) {
    const S = p.size;
    prism(b, g, 'wood', 6, 0.95 * deck, 0.95 * deck, 0.12 * S, -0.04 * S);
    for (let k = 0; k < 12; k++) spike(b, g, k % 2 ? 'wood' : p.trim, 0.1 * S, (k % 2 ? 0.4 : 0.55) * S, 0.98 * deck, 0, k * 30, 28);
  },

  undead(b, g, p, { deck }) {
    const S = p.size;
    const r = 0.85 * deck;
    prism(b, g, 'dark', 4, r, r, 0.06 * S, 0);
    battlements(b, g, p, 4, r);
    // claws at the corners, closing over whatever's inside
    for (const a of [45, 135, 225, 315]) {
      const c = group(g, 'claw', [0, 0, 0], a);
      beam(b, c, p.trim, 0.16 * S, [0, 0, 1.32 * r], [0, 0.6 * S, 1.6 * r]);
      b.mesh(c, new ConeGeometry(0.11 * S, 0.75 * S, 5).translate(0, 0.35 * S, 0), p.trim, [0, 0.55 * S, 1.6 * r], [-28, 0, 0]);
    }
  },

  elf(b, g, p, { deck }) {
    const S = p.size;
    prism(b, g, p.walls, 8, 0.93 * deck, 0.93 * deck, 0.12 * S, -0.02 * S);
    prism(b, g, p.trim, 8, deck, deck, 0.09 * S, -0.02 * S);
    for (let k = 0; k < 8; k++) {
      // a rail of slender posts
      const f = group(g, 'parapet', [0, 0, 0], k * 45);
      b.box(f, p.trim, [2 * deck * Math.tan(22.5 * DEG), 0.07 * S, 0.07 * S], [0, PARAPET * S, 0.93 * deck]);
      b.box(f, p.walls, [0.09 * S, PARAPET * S, 0.09 * S], [0, (PARAPET * S) / 2, 0.93 * deck]);
    }
  },
};

/** A small roof on four posts, a crown of leaves on an elf's. */
function buildRoof(b: PartBuilder, platform: Group, p: TowerParams): void {
  const S = p.size;
  const eaves = HEADROOM * S;
  const r = 0.68 * S;
  const roof = group(platform, 'roof');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(roof, p.style === 'undead' || p.style === 'orc' ? 'hair' : p.trim, [0.08 * S, eaves, 0.08 * S], [sx * 0.52 * S, eaves / 2, sz * 0.52 * S]);
  if (p.style === 'elf') {
    for (let k = 0; k < 6; k++) {
      const a = k * 60 * DEG;
      b.mesh(roof, new IcosahedronGeometry(0.4 * S, 0), k % 2 ? 'scales' : p.roofColor, [0.5 * S * Math.sin(a), eaves + 0.12 * S, 0.5 * S * Math.cos(a)]).scale.y = 0.7;
    }
    b.mesh(roof, new IcosahedronGeometry(0.6 * S, 0), p.roofColor, [0, eaves + 0.4 * S, 0]).scale.y = 0.75;
    return;
  }
  const sides = p.style === 'stone' ? 8 : p.style === 'orc' ? 6 : 4;
  prism(b, roof, p.trim, sides, r, r, 0.08 * S, eaves - 0.04 * S);
  prism(b, roof, p.roofColor, sides, 0.02 * S, r + 0.06 * S, 0.75 * S, eaves);
}

// --- on the walls ---------------------------------------------------------------

/** The door, window slits and team cloths; none of the first two on an open timber frame. */
function buildFittings(b: PartBuilder, content: Group, p: TowerParams, d: TowerDims, out: Tower['fittings'], lights: Mesh[]): void {
  const S = p.size;
  const { height: H, foot, neck } = d;
  // the wall's distance from the middle at a height
  const wall = (y: number) => foot * (p.style === 'stone' ? 0.95 : p.style === 'undead' ? 0.9 : 1) * (1 - y / H) + neck * (y / H);
  const on = (name: string, turn: number, y: number, r = wall(y)) => group(content, name, [Math.sin(turn * DEG) * r, y, Math.cos(turn * DEG) * r], turn);
  // windows where the front shows them, on a flat of the wall; cloths on the flats left
  const windows = { stone: [-45, 45, 180], wood: [], orc: [-60, 60, 180], undead: [-90, 90, 180], elf: [-45, 45, 180] }[p.style];
  const cloths = { stone: [0, -90, 90], wood: [-90, 90], orc: [0], undead: [0], elf: [0, -90, 90] }[p.style];

  if (p.style !== 'wood') {
    const [dw, dh] = [0.55 * S, 0.9 * S];
    const door = on('door', 0, 0, foot);
    b.box(door, p.trim, [dw + 0.16 * S, dh + 0.1 * S, 0.24 * S], [0, (dh + 0.1 * S) / 2, 0]);
    b.box(door, 'hair', [dw, dh, 0.28 * S], [0, dh / 2, 0]);
    b.box(door, p.metal, [dw, 0.07 * S, 0.3 * S], [0, 0.6 * dh, 0]);
    out.push({ obj: door, top: dh + 0.1 * S });
    if (p.style === 'orc' || p.style === 'undead') {
      // a skull over the door
      const skull = on('skull', 0, 1.25 * S);
      b.mesh(skull, new IcosahedronGeometry(0.19 * S, 0), 'bone', [0, 0, 0.1 * S]);
      b.box(skull, 'dark', [0.22 * S, 0.07 * S, 0.06 * S], [0, 0, 0.26 * S]);
      if (p.style === 'orc') for (const s of [-1, 1]) b.cone(skull, 'bone', 0.06 * S, 0.34 * S, [s * 0.25 * S, 0.12 * S, 0.08 * S], [0, 0, -s * 55]);
      out.push({ obj: skull, top: 1.5 * S });
    }

    const y = 0.64 * H;
    for (const turn of windows) {
      const win = on('window', turn, y);
      b.box(win, p.trim, [0.32 * S, 0.62 * S, 0.12 * S]);
      b.box(win, 'dark', [0.18 * S, 0.48 * S, 0.16 * S]);
      const pane = b.box(win, p.light, [0.16 * S, 0.46 * S, 0.19 * S]);
      pane.name = 'glow';
      lights.push(pane);
      out.push({ obj: win, top: y + 0.31 * S });
    }
  }

  if (p.banner) {
    // hung from under the platform; the wood tower's from its parapet, clear of the ladder
    const drop = 0.95 * S;
    const top = H - 0.45 * S;
    for (const turn of cloths) {
      const cloth = on('cloth', turn, top, wall(top) + 0.1 * S);
      b.box(cloth, 'team', [0.46 * S, drop, 0.05 * S], [0, -drop / 2, 0]);
      b.box(cloth, 'team', [0.32 * S, 0.32 * S, 0.05 * S], [0, -drop, 0], [0, 0, 45]);
      b.box(cloth, p.trim, [0.6 * S, 0.08 * S, 0.1 * S]);
      out.push({ obj: cloth, top });
    }
  }
}

// --- magic -----------------------------------------------------------------------

/** A crystal floating over a pedestal, shards circling it; it swells before it shoots. */
function buildCrystal(b: PartBuilder, turret: Group, p: TowerParams): MagicRig {
  const S = p.size;
  b.taper(turret, p.trim, 0.2 * S, 0.34 * S, 0.45 * S, [0, 0.22 * S, 0]);
  b.taper(turret, p.trim, 0.34 * S, 0.2 * S, 0.12 * S, [0, 0.5 * S, 0]);
  const y = 1.3 * S;
  const crystal = group(turret, 'crystal', [0, y, 0]);
  b.mesh(crystal, new OctahedronGeometry(1, 0), p.light).scale.set(0.36 * S, 0.62 * S, 0.36 * S);
  const orbit = group(turret, 'orbit', [0, y, 0]);
  for (let k = 0; k < 3; k++) {
    const a = k * 120 * DEG;
    b.mesh(orbit, new OctahedronGeometry(1, 0), p.light, [0.62 * S * Math.sin(a), 0, 0.62 * S * Math.cos(a)]).scale.set(0.1 * S, 0.2 * S, 0.1 * S);
  }
  const shot = group(turret, 'shot');
  b.mesh(shot, new OctahedronGeometry(1, 0), p.light).scale.set(0.2 * S, 0.2 * S, 0.4 * S);
  return {
    y,
    shot,
    pose: (power, charge, phase) => {
      crystal.visible = orbit.visible = power > 0.01;
      crystal.scale.setScalar(Math.max(0.01, power * (1 + 0.3 * charge)));
      crystal.position.y = y + 0.07 * S * Math.sin(phase * 2 * Math.PI);
      // a quarter turn brings the crystal back, a third the shards
      crystal.rotation.y = phase * 90 * DEG;
      orbit.rotation.y = phase * 120 * DEG;
      orbit.scale.setScalar(Math.max(0.01, power * (1 - 0.35 * charge)));
    },
  };
}

/** A fire in an iron bowl; it roars up before it hurls a fireball. */
function buildFire(b: PartBuilder, turret: Group, p: TowerParams): MagicRig {
  const S = p.size;
  b.taper(turret, p.metal, 0.22 * S, 0.4 * S, 0.3 * S, [0, 0.15 * S, 0]);
  b.taper(turret, p.metal, 0.72 * S, 0.3 * S, 0.4 * S, [0, 0.5 * S, 0]);
  b.cylinder(turret, 'dark', 0.62 * S, 0.04 * S, [0, 0.7 * S, 0], [0, 0, 0], 6);
  const fire = group(turret, 'fire', [0, 0.7 * S, 0]);
  b.mesh(fire, new IcosahedronGeometry(0.4 * S, 0), p.light, [0, 0.16 * S, 0]);
  const tongues = Array.from({ length: 6 }, (_, k) => {
    const [r, a] = k === 5 ? [0, 0] : [0.3 * S, k * 72 * DEG];
    return b.mesh(fire, new ConeGeometry(0.24 * S, 1, 5).translate(0, 0.5, 0), p.light, [r * Math.sin(a), 0.1 * S, r * Math.cos(a)]);
  });
  const shot = group(turret, 'shot');
  b.mesh(shot, new IcosahedronGeometry(0.28 * S, 0), p.light);
  b.mesh(shot, new ConeGeometry(0.22 * S, 0.5 * S, 5), p.light, [0, 0, -0.3 * S], [-90, 0, 0]);
  return {
    y: 1.1 * S,
    shot,
    pose: (power, charge, phase) => {
      fire.visible = power > 0.01;
      fire.scale.setScalar(Math.max(0.01, power * (1 + 0.25 * charge)));
      tongues.forEach((tongue, k) => (tongue.scale.y = S * ((k === 5 ? 1 : 0.65) + 0.18 * Math.sin((phase + k * 0.38) * 2 * Math.PI) + 0.35 * charge)));
    },
  };
}

// --- on the ground -----------------------------------------------------------------

/** Poles and planks round the shaft; the undead and elves raise theirs between pillars of light. */
function buildScaffold(b: PartBuilder, base: Group, p: TowerParams, { height: H, foot }: TowerDims): Group {
  const S = p.size;
  const g = group(base, 'scaffold');
  const magic = p.style === 'undead' || p.style === 'elf';
  const r = foot + (magic ? 0.4 : 0.28) * S;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.cylinder(g, magic ? p.light : 'wood', 0.05 * S, H, [sx * r, H / 2, sz * r], [0, 0, 0], 5);
      if (magic) b.mesh(g, new IcosahedronGeometry(0.12 * S, 0), p.light, [sx * r, H, sz * r]);
    }
  }
  if (magic) return g;
  for (const y of [0.33 * H, 0.66 * H, 0.98 * H]) {
    for (const s of [-1, 1]) {
      b.box(g, 'wood', [2 * r, 0.06 * S, 0.2 * S], [0, y, s * r]);
      b.box(g, 'wood', [0.2 * S, 0.06 * S, 2 * r], [s * r, y, 0]);
    }
  }
  return g;
}

/** Sharpened stakes leaning out all round, a gap left at the front. */
function buildStakes(b: PartBuilder, base: Group, p: TowerParams, { foot }: TowerDims): Group {
  const S = p.size;
  const g = group(base, 'stakes');
  const n = 16;
  for (let k = 2; k <= n - 2; k++) spike(b, g, 'wood', 0.11 * S, (k % 2 ? 0.65 : 0.8) * S, foot + 0.55 * S, 0, (k * 360) / n, 32);
  return g;
}

// --- posing ------------------------------------------------------------------------

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function applyTowerPose(tw: Tower, pose: TowerPose): void {
  const S = tw.size;
  const H = tw.dims.height;
  const build = pose.build ?? 1;
  const fall = clamp01(pose.collapse ?? 0);
  const settle = 1 - 0.7 * (pose.ruin ?? 0);
  const [sx, sz] = pose.shake ?? [0, 0];
  const yaw = tw.root.rotation.y;
  // the jolt too is in the ground's frame, not the aim's
  const back = tw.fixedBase ? -yaw : 0;
  tw.body.position.set(sx * Math.cos(back) + sz * Math.sin(back), 0, sz * Math.cos(back) - sx * Math.sin(back));
  tw.base.rotation.y = back;

  // the shaft goes up first, then the platform on it, and with the last frame what's on that
  const shaftK = clamp01(build / 0.75);
  const deckK = clamp01((build - 0.75) / 0.2);
  const finished = build >= 1;
  const scale = Math.max(0.001, shaftK * (1 - 0.82 * fall) * settle);
  const top = H * scale;
  // by the end nothing's left standing in the heap
  tw.shaft.visible = shaftK > 0 && fall < 0.95;
  tw.shaft.scale.y = scale;
  tw.platform.visible = deckK > 0 && fall < 0.7;
  tw.platform.position.y = top;
  tw.platform.scale.y = Math.max(0.001, deckK * (1 - 0.6 * fall));
  tw.lean.rotation.x = LEAN * fall * DEG;
  for (const f of tw.fittings) f.obj.visible = shaftK > 0 && f.top <= top + 1e-6 && fall < 0.5;
  for (const l of tw.lights) l.visible = pose.lit;

  tw.turret.visible = finished && fall < 0.5;
  tw.turret.position.y = top;
  if (tw.crew && pose.crew) applyPose(tw.crew, pose.crew);
  if (tw.engine && pose.engine) poseWeapon(tw.engine, pose.engine, fall);
  if (tw.magic) {
    tw.magic.pose(pose.power, pose.charge, pose.phase);
    const { shot, y } = tw.magic;
    shot.visible = pose.shot !== undefined;
    shot.position.set(0, y, (pose.shot ?? 0) * (tw.dims.deck + 0.9 * S));
  }
  // the flag streams away from where it aims, so it flips with the mirrored sprites
  if (tw.flag) tw.flag.rotation.y = pose.flag * DEG - back;

  tw.foundation.visible = !finished;
  tw.scaffold.visible = !finished;
  tw.scaffold.scale.y = Math.min(1, shaftK + 0.15);
  if (tw.stakes) {
    const k = clamp01(build / 0.25);
    tw.stakes.visible = k > 0;
    tw.stakes.scale.y = Math.max(0.001, k);
  }
  for (const { mesh, r, up } of tw.rubble) {
    mesh.visible = fall > 0;
    const k = Math.max(0.001, fall);
    mesh.scale.set(k, 0.8 * k * settle, k);
    mesh.position.y = (0.8 * r + up) * k * settle;
  }
}

/** Weathers: stone goes grey, timber rots and blackens, while the rubble settles. */
export function towerDecay(p: TowerParams): DecayRecipe {
  const timber = p.style === 'wood' || p.style === 'elf' || p.style === 'orc';
  return timber
    ? { flesh: [p.walls], rotted: 'hair', bare: 'dark', thin: 1, keep: ['dark', 'bone'], soft: { rot: 'hair', bare: 'hair' } }
    : { flesh: [p.walls], rotted: 'fur', bare: 'fur', thin: 1, keep: ['dark', 'fur', 'bone'], soft: { rot: 'hair', bare: 'hair' } };
}

export function disposeTower(tw: Tower): void {
  if (tw.crew) disposeHumanoid(tw.crew);
  disposeTree(tw.root);
}
