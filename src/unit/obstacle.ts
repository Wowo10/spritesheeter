import { Box3, CylinderGeometry, Euler, Group, IcosahedronGeometry, Mesh, Object3D, Vector3 } from 'three';
import type { ObstaclePose } from '../anim/types';
import type { DecayRecipe } from '../render/decay';
import type { MaterialLibrary } from '../render/materials';
import { METAL_RAMPS, type RampName } from '../render/palette';
import { mulberry32, pick, range, type Rng } from '../rng';
import { disposeTree, PartBuilder } from './parts';
import type { ObstacleParams, ObstacleType } from './obstacle-params';

const DEG = Math.PI / 180;
type V3 = [number, number, number];

/** A fire's flames: a core and tongues that flicker, and embers rising off it. */
interface Fire {
  group: Group;
  tongues: Mesh[];
  embers: Mesh[];
  /** Height of the flames at full size. */
  height: number;
}

/** A part that comes loose when the obstacle is wrecked, and where it ends up lying. */
interface Piece {
  obj: Object3D;
  from: { pos: Vector3; rot: Euler; scale: Vector3 };
  to: { pos: Vector3; rot: Euler; scale: Vector3 };
  /** How high it's flung on the way, at mid-fall. */
  hop: number;
}

export interface Obstacle {
  /** Origin on the ground under its middle, facing +Z. */
  root: Group;
  /** Child of root, jolted when struck; the loose pieces hang off it. */
  body: Group;
  fires: Fire[];
  runes: Mesh[];
  /** Bent by the wind: each by the pose's sway times its weight. */
  swayers: { group: Group; weight: number }[];
  pieces: Piece[];
  size: number;
}

/** How a loose piece falls: thrown `dist` out (along `dir` in the ground plane, radians), turned by `tumble` degrees, squashed to `flatten` of its height. */
interface Fall {
  dist?: number;
  dir?: number;
  tumble?: V3;
  flatten?: number;
  hop?: number;
}

/** World bounds of what's solid under `obj`: drawn meshes, leaving out flames. */
function solidBounds(obj: Object3D): Box3 {
  obj.updateMatrixWorld(true);
  const box = new Box3();
  const visit = (o: Object3D) => {
    if (!o.visible || o.name === 'fire') return;
    if (o instanceof Mesh) box.expandByObject(o, true);
    o.children.forEach(visit);
  };
  visit(obj);
  return box;
}

/** What the builders share. */
class Kit {
  readonly b: PartBuilder;
  readonly rng: Rng;
  readonly S: number;
  readonly fires: Fire[] = [];
  readonly runes: Mesh[] = [];
  readonly swayers: { group: Group; weight: number }[] = [];
  readonly falls: [Object3D, Fall][] = [];

  constructor(
    mats: MaterialLibrary,
    readonly p: ObstacleParams,
    readonly body: Group,
  ) {
    this.b = new PartBuilder(mats);
    this.rng = mulberry32(p.seed * 31 + 7);
    this.S = p.size;
  }

  /** A group at `pos` under `parent`. */
  group(parent: Object3D, name: string, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): Group {
    const g = new Group();
    g.name = name;
    g.position.set(...pos);
    g.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
    parent.add(g);
    return g;
  }

  /** A group on the body that comes loose when wrecked. */
  piece(name: string, pos: V3, fall: Fall, rot: V3 = [0, 0, 0]): Group {
    const g = this.group(this.body, name, pos, rot);
    this.falls.push([g, fall]);
    return g;
  }

  /** Raises or lowers `obj` so its lowest point is `sink` below the ground. */
  settle(obj: Object3D, sink = 0): void {
    obj.position.y -= solidBounds(obj).min.y + sink;
  }

  /** A rough stone: a squashed, turned icosahedron. */
  rock(parent: Object3D, ramp: RampName, r: number, pos: V3, squash: V3 = [1, 0.75, 1]): Mesh {
    const m = this.b.mesh(parent, new IcosahedronGeometry(r, 0), ramp, pos, [range(this.rng, -20, 20), range(this.rng, 0, 360), range(this.rng, -20, 20)]);
    m.scale.set(...squash);
    return m;
  }

  /** A square frustum: a 4-sided cylinder turned so its faces look along the axes. */
  frustum(parent: Object3D, ramp: RampName, top: number, bottom: number, h: number, pos: V3): Mesh {
    return this.b.mesh(parent, new CylinderGeometry(top * Math.SQRT2, bottom * Math.SQRT2, h, 4), ramp, pos, [0, 45, 0]);
  }

  /** A glowing rune, a small mark facing out from a face; built only if the obstacle has runes. */
  rune(parent: Object3D, pos: V3, rot: V3 = [0, 0, 0], scale = 1): void {
    if (!this.p.runes) return;
    const s = this.S * scale;
    const g = this.group(parent, 'rune', pos);
    // turned to face out first, then tilted back with a sloping face
    g.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG, 'YXZ');
    // a stroke and a bar across it, or a little ring of strokes
    const m = this.b.box(g, this.p.glow, [0.03 * s, 0.14 * s, 0.02 * s], [0, 0, 0], [0, 0, pick(this.rng, [0, 20, -20])]);
    const n = this.b.box(g, this.p.glow, [0.1 * s, 0.03 * s, 0.02 * s], [0, pick(this.rng, [-0.04, 0, 0.04]) * s, 0]);
    this.runes.push(m, n);
  }

  /** A patch of moss on a surface at `pos`; built only if the obstacle is mossy. */
  moss(parent: Object3D, pos: V3, r: number): void {
    if (!this.p.moss) return;
    const m = this.b.dome(parent, this.p.foliage, r * this.S, pos);
    m.scale.y = 0.35;
  }

  /** Flames at `pos`, `w` across and `h` tall at full size, in the glow colour. */
  fire(parent: Object3D, pos: V3, w: number, h: number): Fire {
    const { b } = this;
    const group = this.group(parent, 'fire', pos);
    b.mesh(group, new IcosahedronGeometry(w * 0.45, 0), this.p.glow, [0, w * 0.2, 0]);
    const n = 5;
    // pointing up; scaled and placed by applyObstaclePose, since their height flickers
    const tongues = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const r = i === 0 ? 0 : w * 0.25;
      return b.cone(group, this.p.glow, w * (i === 0 ? 0.4 : 0.26), 1, [Math.cos(a) * r, 0, Math.sin(a) * r]);
    });
    const embers = Array.from({ length: 3 }, () => b.mesh(group, new IcosahedronGeometry(w * 0.06, 0), this.p.glow));
    const fire = { group, tongues, embers, height: h };
    this.fires.push(fire);
    return fire;
  }
}

type Builder = (k: Kit) => void;

const campfire: Builder = (k) => {
  const { b, S, p } = k;
  b.cylinder(k.body, 'dark', 0.34 * S, 0.02 * S, [0, 0.01 * S, 0], [0, 0, 0], 10); // ash
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + range(k.rng, -0.1, 0.1);
    k.rock(k.body, p.stone, 0.1 * S * range(k.rng, 0.85, 1.15), [Math.cos(a) * 0.42 * S, 0.05 * S, Math.sin(a) * 0.42 * S], [1, 0.7, 1]);
  }
  // logs leaning together into a cone over the fire
  const n = 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 360 + 20;
    const log = k.piece('log', [0, 0, 0], { dist: 0.25 * S, dir: -a * DEG, tumble: [0, 0, 35] }, [0, a, 0]);
    b.cylinder(log, p.wood, 0.05 * S, 0.62 * S, [0.18 * S, 0.17 * S, 0], [0, 0, 55], 6);
  }
  k.fire(k.body, [0, 0.06 * S, 0], 0.38 * S, 0.75 * S);
};

const brazier: Builder = (k) => {
  const { b, S, p } = k;
  const bowlY = 0.78 * S;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 360;
    const leg = k.group(k.body, 'leg', [0, 0, 0], [0, a, 0]);
    b.box(leg, p.metal, [0.05 * S, bowlY * 1.05, 0.05 * S], [0.2 * S, bowlY / 2, 0], [0, 0, 12]);
    b.box(leg, p.metal, [0.12 * S, 0.04 * S, 0.08 * S], [0.31 * S, 0.02 * S, 0]); // foot
  }
  const bowl = k.piece('bowl', [0, bowlY, 0], { dist: 0.5 * S, dir: 0.3, tumble: [0, 0, 100], hop: 0.2 * S });
  b.taper(bowl, p.metal, 0.36 * S, 0.16 * S, 0.24 * S, [0, 0, 0]);
  b.cylinder(bowl, p.metal, 0.38 * S, 0.04 * S, [0, 0.12 * S, 0], [0, 0, 0], 10); // rim
  for (let i = 0; i < 5; i++) k.rock(bowl, 'dark', 0.08 * S, [range(k.rng, -0.15, 0.15) * S, 0.12 * S, range(k.rng, -0.15, 0.15) * S]);
  k.fire(bowl, [0, 0.13 * S, 0], 0.42 * S, 0.8 * S);
};

/** A broad tree: a stout trunk, a few boughs and a crown of leafy clumps; fells to its side. */
const tree: Builder = (k) => {
  const { b, S, p } = k;
  const cut = 0.25 * S;
  b.taper(k.body, p.wood, 0.25 * S, 0.3 * S, cut, [0, cut / 2, 0]); // the stump it leaves
  const fell = k.piece('tree', [0, cut, 0], { tumble: [0, 0, 84] });
  const sway = k.group(fell, 'sway');
  k.swayers.push({ group: sway, weight: 1 });
  const H = 2.3 * S;
  b.taper(sway, p.wood, 0.14 * S, 0.24 * S, H, [0, H / 2 - cut, 0]);
  for (let i = 0; i < 3; i++) b.cone(k.body, p.wood, 0.1 * S, 0.3 * S, [Math.cos(i * 2.1) * 0.25 * S, 0.1 * S, Math.sin(i * 2.1) * 0.25 * S], [Math.sin(i * 2.1) * 60, 0, -Math.cos(i * 2.1) * 60]);
  for (let i = 0; i < 3; i++) {
    const a = i * 120 + range(k.rng, -20, 20);
    const bough = k.group(sway, 'bough', [0, H * 0.7 - cut, 0], [0, a, 0]);
    b.taper(bough, p.wood, 0.05 * S, 0.1 * S, 0.9 * S, [0.3 * S, 0.3 * S, 0], [0, 0, -50]);
  }
  const top = H - cut + 0.7 * S;
  b.mesh(sway, new IcosahedronGeometry(0.95 * S, 1), p.foliage, [0, top, 0]);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + range(k.rng, -0.3, 0.3);
    const r = range(k.rng, 0.55, 0.75) * S;
    const out = range(k.rng, 0.75, 0.95) * S;
    b.mesh(sway, new IcosahedronGeometry(r, 1), p.foliage, [Math.cos(a) * out, top - range(k.rng, 0.1, 0.5) * S, Math.sin(a) * out]);
  }
  k.moss(k.body, [0.1 * S, 0.02 * S, 0.2 * S], 0.18);
};

/** A tall conifer: tiers of cones on a straight trunk. */
const pine: Builder = (k) => {
  const { b, S, p } = k;
  const cut = 0.22 * S;
  b.taper(k.body, p.wood, 0.17 * S, 0.21 * S, cut, [0, cut / 2, 0]);
  const fell = k.piece('tree', [0, cut, 0], { tumble: [0, 0, 86] });
  const sway = k.group(fell, 'sway');
  k.swayers.push({ group: sway, weight: 0.8 });
  b.taper(sway, p.wood, 0.08 * S, 0.17 * S, 1.6 * S, [0, 0.8 * S - cut, 0]);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const r = (1.05 - 0.2 * i) * S;
    const h = (1.35 - 0.12 * i) * S;
    const y = (0.7 + 0.82 * i) * S + h / 2 - cut;
    b.mesh(sway, new CylinderGeometry(0, r, h, 8), p.foliage, [0, y, 0], [0, range(k.rng, 0, 45), 0]);
  }
};

/** Bare, crooked branches forking off a gnarled trunk. */
const deadTree: Builder = (k) => {
  const { b, S, p } = k;
  const cut = 0.2 * S;
  b.taper(k.body, p.wood, 0.2 * S, 0.26 * S, cut, [0, cut / 2, 0]);
  const fell = k.piece('tree', [0, cut, 0], { tumble: [0, 0, 82] });
  const sway = k.group(fell, 'sway');
  k.swayers.push({ group: sway, weight: 0.4 });
  // each limb is a group at its base, the limb running up its +Y; its children fork off the tip
  const limb = (parent: Object3D, base: V3, rot: V3, len: number, r: number, depth: number) => {
    const g = k.group(parent, 'limb', base, rot);
    b.taper(g, p.wood, r * 0.6, r, len, [0, len / 2, 0]);
    if (depth === 0) return;
    const forks = depth === 2 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const yaw = (i / forks) * 360 + range(k.rng, -40, 40);
      limb(g, [0, len * range(k.rng, 0.75, 1), 0], [0, yaw, range(k.rng, 25, 50)], len * range(k.rng, 0.5, 0.7), r * 0.6, depth - 1);
    }
  };
  limb(sway, [0, -cut, 0], [range(k.rng, -6, 6), 0, range(k.rng, -6, 6)], 1.9 * S, 0.2 * S, 2);
};

const bush: Builder = (k) => {
  const { b, S, p } = k;
  const n = 5 + Math.floor(k.rng() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const out = i === 0 ? 0 : range(k.rng, 0.3, 0.5) * S;
    const r = (i === 0 ? 0.5 : range(k.rng, 0.3, 0.4)) * S;
    const clump = k.piece('clump', [Math.cos(a) * out, r * 0.8, Math.sin(a) * out], { dist: 0.15 * S, dir: a, flatten: 0.4 });
    const sway = k.group(clump, 'sway');
    k.swayers.push({ group: sway, weight: 0.6 });
    b.mesh(sway, new IcosahedronGeometry(r, 1), p.foliage);
    k.settle(clump, 0.03 * S);
    // a few berries
    if (k.rng() < 0.5) b.mesh(sway, new IcosahedronGeometry(0.05 * S, 0), p.team ? 'team' : 'red', [r * 0.7, r * 0.4, r * 0.5]);
  }
};

/** One wooden crate, `s` on a side, sitting on `pos`: planks and a darker frame on the edges. */
function crate(k: Kit, pos: V3, s: number, yaw: number, fall: Fall): void {
  const { b, p } = k;
  const g = k.piece('crate', [pos[0], pos[1] + s / 2, pos[2]], fall, [0, yaw, 0]);
  b.box(g, p.wood, [s, s, s]);
  const edge = p.wood === 'hair' ? 'leather' : 'hair';
  const t = s * 0.1;
  for (const y of [-1, 1]) b.box(g, edge, [s + 0.01, t, s + 0.01], [0, y * (s / 2 - t / 2), 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(g, edge, [t, s + 0.01, t], [(x * (s - t)) / 2, 0, (z * (s - t)) / 2]);
  // a diagonal brace across two faces
  for (const side of [-1, 1]) b.box(g, edge, [t * 0.8, s * 1.2, t * 0.4], [0, 0, side * (s / 2 + 0.005)], [0, 0, 45]);
  if (p.team) b.box(g, 'team', [s * 0.4, s * 0.4, 0.01], [0, 0, s / 2 + 0.01]);
  k.moss(g, [s * 0.2, s / 2, 0], 0.1);
}

const crates: Builder = (k) => {
  const { S } = k;
  const big = 0.75 * S;
  const crush = { flatten: 0.3, hop: 0.05 * S };
  crate(k, [0, 0, 0], big, range(k.rng, -10, 10), { ...crush, dist: 0.1 * S, tumble: [0, 15, 0] });
  if (k.rng() < 0.8) crate(k, [big * 0.95, 0, big * 0.15], 0.58 * S, range(k.rng, 10, 35), { ...crush, dist: 0.25 * S, dir: 0, tumble: [0, 30, 0] });
  if (k.rng() < 0.7) crate(k, [range(k.rng, -0.1, 0.1) * S, big, 0], 0.52 * S, range(k.rng, -30, 30), { dist: 0.65 * S, dir: Math.PI, tumble: [90, 20, 0], flatten: 0.4, hop: 0.2 * S });
};

const barrels: Builder = (k) => {
  const { b, S, p } = k;
  const r = 0.26 * S;
  const h = 0.72 * S;
  const barrel = (pos: V3, rot: V3, fall: Fall) => {
    const g = k.piece('barrel', pos, fall, rot);
    b.mesh(g, new CylinderGeometry(r * 0.88, r * 0.88, h, 10), p.wood);
    b.mesh(g, new CylinderGeometry(r, r, h * 0.55, 10), p.wood); // bulging middle
    for (const y of [-0.38, 0.38]) b.cylinder(g, p.metal, r * 0.93, 0.04 * S, [0, y * h, 0], [0, 0, 0], 10);
    if (p.team) b.cylinder(g, 'team', r * 1.01, 0.08 * S, [0, 0, 0], [0, 0, 0], 10);
  };
  barrel([0, h / 2, 0], [0, 0, 0], { dist: 0.3 * S, dir: 2, tumble: [90, 0, 0] });
  barrel([r * 2.05, h / 2, -r * 0.4], [0, 30, 0], { dist: 0.2 * S, dir: 0.5, tumble: [0, 0, 90] });
  if (k.rng() < 0.7) barrel([r * 0.6, r, r * 2.4], [0, range(k.rng, -30, 30), 90], { dist: 0.3 * S, dir: Math.PI / 2, tumble: [0, 0, 0] });
};

const haystack: Builder = (k) => {
  const { b, S, p } = k;
  const R = 0.75 * S;
  const stack = k.piece('stack', [0, 0, 0], { flatten: 0.35, dist: 0 });
  b.taper(stack, p.foliage, R, R * 0.95, 0.55 * S, [0, 0.275 * S, 0]);
  const top = b.dome(stack, p.foliage, R, [0, 0.55 * S, 0]);
  top.scale.y = 1.1;
  // wisps of straw sticking out
  for (let i = 0; i < 10; i++) {
    const a = range(k.rng, 0, Math.PI * 2);
    const y = range(k.rng, 0.1, 1.1) * S;
    const out = y > 0.55 * S ? R * Math.sqrt(Math.max(0, 1 - ((y - 0.55 * S) / (R * 1.1)) ** 2)) : R;
    b.box(stack, p.foliage, [0.02 * S, 0.02 * S, 0.22 * S], [Math.cos(a) * out, y, Math.sin(a) * out], [range(k.rng, -30, 30), (-a / DEG) + 90, 0]);
  }
  // a pitchfork stuck in the top
  const fork = k.piece('fork', [0.2 * S, 0.9 * S, 0.1 * S], { dist: 0.6 * S, dir: 0, tumble: [0, 0, -75], hop: 0.1 * S }, [10, 0, -20]);
  b.cylinder(fork, p.wood, 0.025 * S, 1.3 * S, [0, 0.5 * S, 0], [0, 0, 0], 6);
  for (const x of [-1, 0, 1]) b.box(fork, p.metal, [0.015 * S, 0.22 * S, 0.015 * S], [x * 0.05 * S, 1.2 * S, 0]);
  b.box(fork, p.metal, [0.13 * S, 0.02 * S, 0.02 * S], [0, 1.1 * S, 0]);
};

const boulder: Builder = (k) => {
  const { S, p } = k;
  const main = k.piece('rock', [0, 0.45 * S, 0], { dist: 0.2 * S, dir: 1, tumble: [0, 0, 0], flatten: 0.6 });
  k.rock(main, p.stone, 0.7 * S, [0, 0, 0], [1.1, 0.75, 0.95]);
  k.rune(main, [0, 0.1 * S, 0.62 * S], [0, 0, 0], 1.5);
  k.moss(main, [0.1 * S, 0.45 * S, 0], 0.3);
  k.settle(main, 0.04 * S);
  const n = 2 + Math.floor(k.rng() * 3);
  for (let i = 0; i < n; i++) {
    const a = range(k.rng, 0, Math.PI * 2);
    const r = range(k.rng, 0.2, 0.38) * S;
    const g = k.piece('rock', [Math.cos(a) * 0.75 * S, r * 0.6, Math.sin(a) * 0.75 * S], { dist: 0.3 * S, dir: a });
    k.rock(g, p.stone, r, [0, 0, 0]);
    k.settle(g, 0.03 * S);
  }
};

/** A statue raising a sword, on a stepped plinth with a plaque. */
const monument: Builder = (k) => {
  const { b, S, p } = k;
  b.box(k.body, p.stone, [1.7 * S, 0.2 * S, 1.7 * S], [0, 0.1 * S, 0]);
  b.box(k.body, p.stone, [1.35 * S, 0.2 * S, 1.35 * S], [0, 0.3 * S, 0]);
  const plinthH = 1.0 * S;
  const top = 0.4 * S + plinthH;
  b.box(k.body, p.stone, [0.8 * S, plinthH, 0.8 * S], [0, 0.4 * S + plinthH / 2, 0]);
  b.box(k.body, p.stone, [0.95 * S, 0.12 * S, 0.95 * S], [0, top, 0]); // cornice
  b.box(k.body, p.metal, [0.45 * S, 0.3 * S, 0.03 * S], [0, 0.95 * S, 0.41 * S]); // plaque
  for (const [x, z, yaw] of [[0.41, 0, 90], [-0.41, 0, -90], [0, -0.41, 180]] as V3[]) k.rune(k.body, [x * S, 0.95 * S, z * S], [0, yaw, 0], 1.2);
  if (p.team) {
    // a banner hanging down the front from the cornice
    b.box(k.body, 'team', [0.32 * S, 0.7 * S, 0.02 * S], [0.25 * S, top - 0.4 * S, 0.42 * S]);
    b.box(k.body, 'team', [0.32 * S, 0.7 * S, 0.02 * S], [-0.25 * S, top - 0.4 * S, 0.42 * S]);
  }
  k.moss(k.body, [0.6 * S, 0.2 * S, 0.5 * S], 0.2);
  // the statue, in bronze, or in the stone of the plinth
  const st = k.rng() < 0.5 ? p.metal : p.stone;
  const base = top + 0.06 * S;
  const legs = k.piece('statueLegs', [0, base, 0], { dist: 0.9 * S, dir: 0.4, tumble: [0, 0, 90], hop: 0.2 * S });
  b.box(legs, st, [0.4 * S, 0.06 * S, 0.3 * S], [0, 0.03 * S, 0]);
  for (const x of [-1, 1]) b.taper(legs, st, 0.08 * S, 0.06 * S, 0.6 * S, [x * 0.1 * S, 0.36 * S, 0]);
  const torso = k.piece('statueTorso', [0, base + 0.66 * S, 0], { dist: 1.1 * S, dir: 2.5, tumble: [90, 0, 0], hop: 0.3 * S });
  b.taper(torso, st, 0.22 * S, 0.16 * S, 0.6 * S, [0, 0.3 * S, 0]);
  b.box(torso, st, [0.12 * S, 0.5 * S, 0.12 * S], [-0.28 * S, 0.3 * S, 0], [0, 0, -10]); // arm at side
  const head = k.piece('statueHead', [0, base + 1.4 * S, 0], { dist: 1.3 * S, dir: 4, tumble: [0, 0, 30], hop: 0.4 * S });
  b.mesh(head, new IcosahedronGeometry(0.14 * S, 1), st);
  const arm = k.piece('statueArm', [0.25 * S, base + 1.2 * S, 0], { dist: 1.2 * S, dir: 5.5, tumble: [0, 0, -90], hop: 0.3 * S });
  b.box(arm, st, [0.11 * S, 0.45 * S, 0.11 * S], [0.08 * S, 0.2 * S, 0], [0, 0, -20]);
  b.box(arm, st, [0.05 * S, 0.75 * S, 0.02 * S], [0.18 * S, 0.75 * S, 0], [0, 0, -10]); // blade
  b.box(arm, st, [0.2 * S, 0.04 * S, 0.04 * S], [0.15 * S, 0.4 * S, 0], [0, 0, -10]); // guard
};

/** A tall pointed pillar, its shaft in three courses so it breaks apart, runes running down each face. */
const obelisk: Builder = (k) => {
  const { b, S, p } = k;
  b.box(k.body, p.stone, [1.0 * S, 0.25 * S, 1.0 * S], [0, 0.125 * S, 0]);
  b.box(k.body, p.stone, [0.8 * S, 0.2 * S, 0.8 * S], [0, 0.35 * S, 0]);
  k.moss(k.body, [0.35 * S, 0.25 * S, 0.3 * S], 0.15);
  const base = 0.45 * S;
  const H = 2.7 * S;
  const [bottom, topW] = [0.3 * S, 0.17 * S];
  const half = (y: number) => bottom + ((topW - bottom) * y) / H;
  const slope = Math.atan((bottom - topW) / H) / DEG;
  const courses = 3;
  for (let i = 0; i < courses; i++) {
    const [y0, y1] = [(i * H) / courses, ((i + 1) * H) / courses];
    const h = y1 - y0;
    const fall: Fall = i === 0 ? {} : { dist: (0.6 + 0.6 * i) * S, dir: 0.8 + i * 1.7, tumble: [90, 10 * i, 0], hop: 0.15 * S };
    const course = k.piece('course', [0, base + y0 + h / 2, 0], fall);
    k.frustum(course, p.stone, half(y1), half(y0), h, [0, 0, 0]);
    if (i === courses - 1) {
      k.frustum(course, p.metal, 0, half(y1) * 1.02, 0.35 * S, [0, h / 2 + 0.175 * S, 0]); // pyramidion
    }
    for (let face = 0; face < 4; face++) {
      for (const f of [0.3, 0.75]) {
        const y = y0 + f * h;
        const a = (face * 90 * Math.PI) / 180;
        const out = half(y) + 0.005;
        k.rune(course, [Math.sin(a) * out, y - (y0 + h / 2), Math.cos(a) * out], [-slope, face * 90, 0]);
      }
    }
  }
};

/** A stone table on two pedestals, a cloth over it, candles, and a flame floating above it. */
const altar: Builder = (k) => {
  const { b, S, p } = k;
  b.box(k.body, p.stone, [1.6 * S, 0.15 * S, 1.1 * S], [0, 0.075 * S, 0]);
  const tableY = 0.8 * S;
  for (const x of [-1, 1]) {
    b.box(k.body, p.stone, [0.35 * S, tableY - 0.15 * S, 0.55 * S], [x * 0.42 * S, (tableY + 0.15 * S) / 2, 0]);
    k.rune(k.body, [x * 0.42 * S, 0.5 * S, 0.28 * S], [0, 0, 0], 1.2);
  }
  k.moss(k.body, [-0.6 * S, 0.15 * S, 0.4 * S], 0.15);
  for (const x of [-1, 1]) {
    const slab = k.piece('slab', [x * 0.35 * S, tableY + 0.1 * S, 0], { dist: 0.35 * S, dir: x > 0 ? 0 : Math.PI, tumble: [0, 0, -x * 25], hop: 0.05 * S });
    b.box(slab, p.stone, [0.7 * S, 0.2 * S, 0.85 * S]);
    if (p.team) b.box(slab, 'team', [0.7 * S, 0.02 * S, 0.4 * S], [0, 0.11 * S, 0]);
    for (const z of [-0.3, 0.25]) {
      // candles at the corners, each with a little flame
      const cx = x * 0.25 * S;
      b.cylinder(slab, 'bone', 0.03 * S, 0.16 * S, [cx, 0.18 * S, z * S], [0, 0, 0], 6);
      k.fire(slab, [cx, 0.26 * S, z * S], 0.06 * S, 0.1 * S);
    }
  }
  if (p.team) b.box(k.body, 'team', [0.4 * S, 0.5 * S, 0.02 * S], [0, tableY - 0.05 * S, 0.44 * S]); // hanging down the front
  k.fire(k.body, [0, tableY + 0.5 * S, 0], 0.3 * S, 0.45 * S);
};

const tombstone: Builder = (k) => {
  const { b, S, p } = k;
  const mound = b.dome(k.body, 'hair', 0.45 * S, [0, 0, 0.45 * S]);
  mound.scale.set(1, 0.4, 1.7);
  k.moss(k.body, [0.1 * S, 0.12 * S, 0.5 * S], 0.2);
  const stone = k.piece('stone', [0, 0, 0], { dist: 0.15 * S, dir: -Math.PI / 2, tumble: [-80, 0, 0] });
  if (k.rng() < 0.6) {
    // a slab with a rounded top
    b.box(stone, p.stone, [0.6 * S, 0.65 * S, 0.14 * S], [0, 0.325 * S, 0]);
    b.mesh(stone, new CylinderGeometry(0.3 * S, 0.3 * S, 0.14 * S, 12, 1, false, 0, Math.PI), p.stone, [0, 0.65 * S, 0], [90, 90, 0]);
  } else {
    // a cross
    b.box(stone, p.stone, [0.16 * S, 1.0 * S, 0.14 * S], [0, 0.5 * S, 0]);
    b.box(stone, p.stone, [0.6 * S, 0.16 * S, 0.14 * S], [0, 0.72 * S, 0]);
  }
  b.box(stone, p.stone, [0.7 * S, 0.1 * S, 0.24 * S], [0, 0.05 * S, 0]); // foot
  k.rune(stone, [0, 0.45 * S, -0.075 * S], [0, 180, 0], 1.3);
  k.rune(stone, [0, 0.45 * S, 0.075 * S], [0, 0, 0], 1.3);
};

/** A ring of stones round dark water, two posts holding a little roof, a crank and a bucket. */
const well: Builder = (k) => {
  const { b, S, p } = k;
  const R = 0.58 * S;
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    b.box(k.body, p.stone, [0.36 * S, 0.62 * S, 0.2 * S], [Math.cos(a) * R, 0.31 * S, Math.sin(a) * R], [0, -a / DEG + 90, 0]);
    if (i % 3 === 0) k.moss(k.body, [Math.cos(a) * R, 0.62 * S, Math.sin(a) * R], 0.12);
  }
  b.cylinder(k.body, 'blue', R - 0.1 * S, 0.02 * S, [0, 0.4 * S, 0], [0, 0, 0], 10);
  k.rune(k.body, [0, 0.35 * S, R + 0.1 * S], [0, 0, 0], 1.2);
  const postH = 1.55 * S;
  for (const x of [-1, 1]) {
    const post = k.piece('post', [x * (R + 0.02 * S), 0, 0], { dist: 0.5 * S, dir: x > 0 ? 0 : Math.PI, tumble: [0, 0, -x * 88], hop: 0 });
    b.box(post, p.wood, [0.1 * S, postH, 0.1 * S], [0, postH / 2, 0]);
  }
  const roof = k.piece('roof', [0, postH, 0], { dist: 0.7 * S, dir: Math.PI / 2, tumble: [25, 15, 0], hop: 0.1 * S });
  for (const side of [-1, 1]) b.box(roof, p.team ? 'team' : p.wood, [1.6 * S, 0.06 * S, 0.62 * S], [0, 0.18 * S, side * 0.26 * S], [side * 32, 0, 0]);
  b.box(roof, p.wood, [1.7 * S, 0.08 * S, 0.08 * S], [0, 0.36 * S, 0]);
  const crank = k.piece('crank', [0, postH - 0.35 * S, 0], { dist: 0.3 * S, dir: -Math.PI / 2, tumble: [0, 40, 0] });
  b.cylinder(crank, p.wood, 0.06 * S, 2 * R, [0, 0, 0], [0, 0, 90], 6);
  b.box(crank, p.metal, [0.03 * S, 0.2 * S, 0.03 * S], [R + 0.08 * S, -0.1 * S, 0]);
  b.box(crank, 'leather', [0.015 * S, 0.3 * S, 0.015 * S], [0, -0.15 * S, 0]);
  b.taper(crank, p.wood, 0.11 * S, 0.09 * S, 0.16 * S, [0, -0.38 * S, 0]); // bucket
  b.cylinder(crank, p.metal, 0.115 * S, 0.02 * S, [0, -0.33 * S, 0], [0, 0, 0], 8);
};

const fence: Builder = (k) => {
  const { b, S, p } = k;
  const posts = 3 + Math.floor(k.rng() * 2);
  const gap = 0.7 * S;
  const x0 = (-(posts - 1) * gap) / 2;
  const H = 0.95 * S;
  for (let i = 0; i < posts; i++) {
    const lean = range(k.rng, -5, 5);
    const post = k.piece('post', [x0 + i * gap, 0, 0], { dist: 0.15 * S, dir: Math.PI / 2, tumble: [k.rng() < 0.5 ? 88 : -88, range(k.rng, -20, 20), 0] }, [lean, 0, range(k.rng, -4, 4)]);
    b.box(post, p.wood, [0.11 * S, H, 0.11 * S], [0, H / 2, 0]);
    b.mesh(post, new CylinderGeometry(0, 0.08 * S, 0.1 * S, 4), p.wood, [0, H + 0.05 * S, 0], [0, 45, 0]);
    k.moss(post, [0, 0.05 * S, 0.06 * S], 0.06);
  }
  for (let i = 0; i < posts - 1; i++) {
    for (const y of [0.35, 0.75]) {
      const rail = k.piece('rail', [x0 + (i + 0.5) * gap, y * S, 0.07 * S], { dist: range(k.rng, 0.1, 0.5) * S, dir: Math.PI / 2 + range(k.rng, -0.5, 0.5), tumble: [0, range(k.rng, -40, 40), 0] }, [0, 0, range(k.rng, -3, 3)]);
      b.box(rail, p.wood, [gap + 0.12 * S, 0.08 * S, 0.04 * S]);
    }
  }
  if (p.team) b.box(k.body, 'team', [0.25 * S, 0.3 * S, 0.02 * S], [x0, 0.6 * S, 0.1 * S]); // a tattered flag tied on
};

/** A ring of rough standing stones around a flat one, runes on their faces. */
const standingStones: Builder = (k) => {
  const { b, S, p } = k;
  const n = 5 + Math.floor(k.rng() * 2);
  const R = 1.05 * S;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + range(k.rng, -0.15, 0.15);
    const h = range(k.rng, 1.0, 1.5) * S;
    const w = range(k.rng, 0.28, 0.36) * S;
    const yaw = -a / DEG + 90;
    // the stones fall outward; a few still stand
    const fall: Fall = k.rng() < 0.7 ? { dist: 0.1 * S, dir: a, tumble: [88, 0, 0] } : {};
    const stone = k.piece('menhir', [Math.cos(a) * R, 0, Math.sin(a) * R], fall, [range(k.rng, -5, 5), yaw, range(k.rng, -5, 5)]);
    // turned to face the middle first, so tipping it over (about its own x) drops it outward
    stone.rotation.order = 'YXZ';
    b.mesh(stone, new CylinderGeometry(w * 0.55, w * 0.75, h, 4), p.stone, [0, h / 2, 0], [0, 45, 0]).scale.set(1, 1, 0.6);
    b.mesh(stone, new CylinderGeometry(0, w * 0.55 * Math.SQRT1_2, 0.15 * S, 4), p.stone, [0, h + 0.075 * S, 0], [0, 45, 0]).scale.set(1, 1, 0.6);
    k.rune(stone, [0, h * 0.6, -w * 0.3], [0, 180, 0]);
    k.moss(stone, [0, 0.05 * S, w * 0.25], 0.12);
  }
  const center = b.mesh(k.body, new CylinderGeometry(0.4 * S, 0.45 * S, 0.18 * S, 7), p.stone, [0, 0.09 * S, 0]);
  center.scale.z = 0.7;
  k.rune(k.body, [0, 0.19 * S, 0], [-90, 0, 0], 1.6);
};

const BUILDERS: Record<ObstacleType, Builder> = {
  campfire,
  brazier,
  tree,
  pine,
  deadTree,
  bush,
  crate: crates,
  barrels,
  haystack,
  boulder,
  monument,
  obelisk,
  altar,
  tombstone,
  well,
  fence,
  standingStones,
};

export function buildObstacle(p: ObstacleParams, mats: MaterialLibrary): Obstacle {
  const root = new Group();
  root.name = 'obstacle';
  const body = new Group();
  body.name = 'body';
  root.add(body);
  const k = new Kit(mats, p, body);
  BUILDERS[p.type](k);
  const pieces = k.falls.map(([obj, fall]) => restingPlace(obj, fall, k));
  return { root, body, fires: k.fires, runes: k.runes, swayers: k.swayers, pieces, size: p.size };
}

/** Where a loose piece comes to rest: thrown out, turned as it falls, and lying on the ground. */
function restingPlace(obj: Object3D, fall: Fall, k: Kit): Piece {
  const from = { pos: obj.position.clone(), rot: obj.rotation.clone(), scale: obj.scale.clone() };
  // thrown away from the middle, or any way if it was in the middle
  const dir = fall.dir ?? (Math.hypot(from.pos.x, from.pos.z) > 0.01 ? Math.atan2(from.pos.z, from.pos.x) : k.rng() * Math.PI * 2);
  const dist = fall.dist ?? 0;
  const [tx, ty, tz] = fall.tumble ?? [0, 0, 0];
  const rot = new Euler(from.rot.x + tx * DEG, from.rot.y + ty * DEG, from.rot.z + tz * DEG, from.rot.order);
  const scale = from.scale.clone();
  scale.y *= fall.flatten ?? 1;
  // lay it down there, then drop it until its lowest point touches the ground
  obj.rotation.copy(rot);
  obj.scale.copy(scale);
  obj.position.set(from.pos.x + Math.cos(dir) * dist, from.pos.y, from.pos.z + Math.sin(dir) * dist);
  const box = solidBounds(obj);
  const pos = obj.position.clone();
  pos.y -= box.min.y;
  obj.position.copy(from.pos);
  obj.rotation.copy(from.rot);
  obj.scale.copy(from.scale);
  obj.updateMatrixWorld(true);
  return { obj, from, to: { pos, rot, scale }, hop: fall.hop ?? 0 };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** A stable pseudo-random number in [0, 1) for two integers. */
const hash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function applyObstaclePose(o: Obstacle, pose: ObstaclePose): void {
  const [sx, sz] = pose.shake ?? [0, 0];
  o.body.position.set(sx, 0, sz);

  for (const { group, weight } of o.swayers) group.rotation.set(0.35 * pose.sway * weight * DEG, 0, pose.sway * weight * DEG);

  const wreck = pose.wreck ?? 0;
  for (const pc of o.pieces) {
    const e = wreck;
    const { from, to } = pc;
    pc.obj.position.set(lerp(from.pos.x, to.pos.x, e), lerp(from.pos.y, to.pos.y, e) + pc.hop * Math.sin(Math.PI * wreck), lerp(from.pos.z, to.pos.z, e));
    pc.obj.rotation.set(lerp(from.rot.x, to.rot.x, e), lerp(from.rot.y, to.rot.y, e), lerp(from.rot.z, to.rot.z, e));
    pc.obj.scale.set(lerp(from.scale.x, to.scale.x, e), lerp(from.scale.y, to.scale.y, e), lerp(from.scale.z, to.scale.z, e));
    // tumbling, a piece would swing through the ground: it rides over it instead
    if (wreck > 0 && wreck < 1) {
      const floor = o.body.getWorldPosition(new Vector3()).y;
      const under = floor - solidBounds(pc.obj).min.y;
      if (under > 0) pc.obj.position.y += under;
    }
  }

  const { scale, flicker } = pose.fire;
  for (const f of o.fires) {
    f.group.visible = scale > 0.01;
    f.group.scale.setScalar(Math.max(scale, 0.01));
    const n = f.tongues.length;
    f.tongues.forEach((tongue, i) => {
      // each tongue leaps on its own beat; the middle one is tallest
      const h = f.height * (i === 0 ? 1 : 0.7) * (0.75 + 0.25 * Math.sin((flicker + i / n) * Math.PI * 2 * (i % 2 ? 1 : 2)));
      tongue.scale.y = h;
      tongue.position.y = h / 2;
    });
    f.embers.forEach((ember, i) => {
      // rising and drifting off, then starting low again
      const rise = (flicker + i / f.embers.length) % 1;
      const a = i * 2.4 + rise * 2;
      ember.position.set(Math.cos(a) * 0.15 * f.height, f.height * (0.6 + 0.9 * rise), Math.sin(a) * 0.15 * f.height);
      ember.visible = rise < 0.85;
    });
  }

  // the runes near the threshold blink, a new pick every eighth of a cycle
  const beat = Math.floor(pose.glow >= 1 ? 0 : pose.fire.flicker * 8);
  o.runes.forEach((r, i) => {
    r.visible = pose.glow >= 1 || hash(Math.floor(i / 2), beat) < pose.glow;
  });
}

/**
 * Left to the weather: timber greys and rots to stumps of darker wood, leaves, hay and cloth
 * wither and are gone; stone and metal stay.
 */
export function obstacleDecay(p: ObstacleParams): DecayRecipe {
  return { flesh: [p.wood], rotted: 'hair', bare: 'dark', thin: 0.7, keep: [p.stone, ...METAL_RAMPS, 'dark', 'bone', 'fur'], soft: { rot: 'tawny', bare: 'hide' } };
}

export function disposeObstacle(o: Obstacle): void {
  disposeTree(o.root);
}
