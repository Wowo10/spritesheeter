import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, LatheGeometry, Mesh, Object3D, OctahedronGeometry, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import type { LandmarkPose } from '../anim/types';
import type { DecayRecipe } from '../render/decay';
import type { MaterialLibrary } from '../render/materials';
import type { RampName } from '../render/palette';
import { hash01 } from './building-params';
import type { LandmarkParams, LandmarkType } from './landmark-params';
import { disposeTree, PartBuilder } from './parts';

type V3 = [number, number, number];

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const PUFFS = 4;
/** How far it leans once it has fallen, in degrees. */
const LEAN = 8;

/** A piece that goes up, and comes down, as one: scaled in height from its foot. */
interface Part {
  obj: Group;
  /** Height of its foot when finished. */
  y: number;
  /** When it goes up, as shares of the build. */
  from: number;
  to: number;
}

/** Moves with the cycle: `work` is 0 at rest and 1 running, `lights` 0 when the fires are out. */
type Mover = (phase: number, work: number, lights: number) => void;

export interface Landmark {
  /** Origin: on the ground under its middle, its front facing +Z. */
  root: Group;
  /** Child of root that jolts when it's hit. */
  body: Group;
  /** Leans as it falls. */
  lean: Group;
  parts: Part[];
  /** Windows, and a fixed number that decides when each is lit. */
  lights: { pane: Mesh; hash: number }[];
  movers: Mover[];
  /** Each chimney's puffs. */
  smoke: Mesh[][];
  flags: Group[];
  /** Around it while it goes up; null for those that grow. */
  scaffold: Group | null;
  rubble: { mesh: Mesh; r: number }[];
}

/** What a type's builder works with. Sizes are at size 1; the whole is scaled after. */
class Kit {
  readonly parts: Part[] = [];
  readonly lights: Landmark['lights'] = [];
  readonly movers: Mover[] = [];
  readonly smoke: Mesh[][] = [];
  readonly flags: Group[] = [];

  constructor(
    readonly b: PartBuilder,
    readonly p: LandmarkParams,
    readonly root: Group,
  ) {}

  /** A piece whose foot is at `y`, going up between `from` and `to`. */
  part(name: string, from: number, to: number, y = 0): Group {
    const obj = group(this.root, name, [0, y, 0]);
    this.parts.push({ obj, y, from, to });
    return obj;
  }

  rand(...n: number[]): number {
    return hash01(this.p.seed, 271, ...n);
  }

  /** A straight bar from one point to another. */
  rod(parent: Object3D, ramp: RampName, r: number, from: V3, to: V3, segments = 5): Mesh {
    const [a, z] = [new Vector3(...from), new Vector3(...to)];
    const dir = z.clone().sub(a);
    const m = this.b.mesh(parent, new CylinderGeometry(r, r, dir.length(), segments), ramp, a.clone().add(z).multiplyScalar(0.5).toArray());
    m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
    return m;
  }

  rock(parent: Object3D, ramp: RampName, r: number, pos: V3, squash = 0.8, turn = 0): Mesh {
    const m = this.b.mesh(parent, new IcosahedronGeometry(r, 0), ramp, pos, [0, turn, 0]);
    m.scale.y = squash;
    return m;
  }

  /** A solid turned around the vertical, from [radius, height] pairs, bottom to top. */
  lathe(parent: Object3D, ramp: RampName, profile: [number, number][], sides = 10): Mesh {
    return this.b.mesh(parent, new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides), ramp);
  }

  /** A pane that lights up; `round` makes it a disc. It faces +Z. */
  window(parent: Object3D, w: number, h: number, pos: V3, turn = 0, round = false): void {
    const g = group(parent, 'window', pos, turn);
    const { b, p } = this;
    const layer = (ramp: RampName, grow: number, z: number) =>
      round ? b.cylinder(g, ramp, w / 2 + grow, 0.06, [0, 0, z], [90, 0, 0], 8) : b.box(g, ramp, [w + 2 * grow, h + 2 * grow, 0.06], [0, 0, z]);
    layer(p.trim === p.walls ? 'hair' : p.trim, 0.06, 0);
    layer('dark', 0, 0.025);
    const pane = layer(p.light, -0.01, 0.05);
    pane.name = 'glow';
    this.lights.push({ pane, hash: this.rand(1, this.lights.length) });
  }

  door(parent: Object3D, w: number, h: number, pos: V3, turn = 0): void {
    const g = group(parent, 'door', pos, turn);
    const { b, p } = this;
    b.box(g, p.trim === p.walls ? 'fur' : p.trim, [w + 0.16, h + 0.1, 0.16], [0, (h + 0.1) / 2, 0]);
    b.box(g, p.trim === 'hair' ? 'leather' : 'hair', [w, h, 0.2], [0, h / 2, 0]);
    b.box(g, p.metal, [0.08, 0.08, 0.24], [0.3 * w, 0.5 * h, 0]);
  }

  /** Puffs rising from `pos`. */
  chimneySmoke(parent: Object3D, pos: V3, ramp: RampName = 'fur'): void {
    const g = group(parent, 'smoke', pos);
    this.smoke.push(Array.from({ length: PUFFS }, () => this.b.mesh(g, new IcosahedronGeometry(1, 0), ramp)));
  }

  /** The team's flag on a pole. */
  flag(parent: Object3D, pos: V3, pole = 0.8): void {
    if (!this.p.banner) return;
    const g = group(parent, 'pole', pos);
    this.b.cylinder(g, 'wood', 0.03, pole, [0, pole / 2, 0], [0, 0, 0], 6);
    const flag = group(g, 'flag', [0, pole - 0.03, 0], 65);
    this.b.box(flag, 'team', [0.03, 0.32, 0.48], [0, -0.16, -0.25]);
    this.flags.push(flag);
  }

  /** A cloth of the team's hung from `pos`, facing +Z turned by `turn`. */
  cloth(parent: Object3D, w: number, drop: number, pos: V3, turn = 0): void {
    if (!this.p.banner) return;
    const g = group(parent, 'cloth', pos, turn);
    this.b.box(g, 'team', [w, drop, 0.05], [0, -drop / 2, 0]);
    this.b.box(g, 'team', [w * 0.7, w * 0.7, 0.05], [0, -drop, 0], [0, 0, 45]);
    this.b.box(g, this.p.metal, [w + 0.12, 0.08, 0.1]);
  }

  /** A fire that flickers, and flares up when it's working. */
  fire(parent: Object3D, r: number, pos: V3): void {
    const g = group(parent, 'fire', pos);
    this.b.cone(g, this.p.light, r, 2.4 * r, [0, 1.1 * r, 0]);
    this.b.cone(g, this.p.light, 0.6 * r, 1.6 * r, [0.55 * r, 0.7 * r, 0.2 * r], [0, 0, -14]);
    this.b.cone(g, this.p.light, 0.6 * r, 1.5 * r, [-0.55 * r, 0.7 * r, -0.1 * r], [0, 0, 14]);
    const off = this.rand(2, pos[0] * 10, pos[2] * 10);
    this.movers.push((phase, work, lights) => {
      g.visible = lights > 0;
      const s = 0.85 + 0.35 * work;
      g.scale.set(s, s * (1 + 0.18 * Math.sin((phase + off) * TAU)), s);
      g.rotation.y = phase * TAU;
    });
  }

  /** A bowl of fire on a stand. */
  brazier(parent: Object3D, x: number, z: number, h = 0.55): void {
    this.b.taper(parent, this.p.metal, 0.07, 0.16, h, [x, h / 2, z]);
    this.b.taper(parent, this.p.metal, 0.26, 0.12, 0.2, [x, h + 0.08, z]);
    this.fire(parent, 0.18, [x, h + 0.15, z]);
  }

  /** A cog facing +Z, its first tooth at `at` degrees from +X. */
  cog(parent: Object3D, ramp: RampName, r: number, teeth: number, spokes: number, pos: V3, at = 0): Group {
    const g = group(parent, 'cog', pos);
    const { b } = this;
    const depth = 0.16;
    const tooth = (0.52 * TAU * r) / teeth;
    b.mesh(g, new TorusGeometry(0.76 * r, 0.14 * r, 4, 2 * teeth), ramp).scale.z = depth / (0.2 * r);
    for (let k = 0; k < teeth; k++) {
      const a = at * DEG + (k / teeth) * TAU;
      b.box(g, ramp, [0.26 * r, tooth, depth], [0.98 * r * Math.cos(a), 0.98 * r * Math.sin(a), 0], [0, 0, a / DEG]);
    }
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * TAU;
      b.box(g, ramp, [0.7 * r, 0.16 * r, depth * 0.7], [0.4 * r * Math.cos(a), 0.4 * r * Math.sin(a), 0], [0, 0, a / DEG]);
    }
    b.cylinder(g, ramp, 0.22 * r, depth * 1.7, [0, 0, 0], [90, 0, 0]);
    b.cylinder(g, 'dark', 0.09 * r, depth * 1.8, [0, 0, 0], [90, 0, 0], 6);
    return g;
  }
}

function group(parent: Object3D, name: string, pos: V3 = [0, 0, 0], turn = 0): Group {
  const g = new Group();
  g.name = name;
  g.position.set(...pos);
  g.rotation.y = turn * DEG;
  parent.add(g);
  return g;
}

/** A gable roof's solid: `w` wide at the eaves, `rise` tall, running `len` along Z. */
function gable(w: number, rise: number, len: number): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, rise);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

// --- the types -------------------------------------------------------------------

function windmill(k: Kit): void {
  const { b, p } = k;
  const H = 3;
  const at = (y: number) => 1.3 - (0.42 * y) / H;
  const walls = k.part('walls', 0, 0.55);
  const drum = (ramp: RampName, y0: number, y1: number, grow: number) =>
    b.mesh(walls, new CylinderGeometry(at(y1) + grow, at(y0) + grow, y1 - y0, 8), ramp, [0, (y0 + y1) / 2, 0], [0, 22.5, 0]);
  drum(p.walls, 0, H, 0);
  drum('fur', 0, 0.3, 0.1);
  drum(p.trim, 1.45, 1.58, 0.07);
  drum(p.trim, H - 0.14, H, 0.07);
  const face = (y: number) => at(y) * Math.cos(22.5 * DEG);
  k.door(walls, 0.55, 0.9, [0, 0, face(0.4) + 0.03]);
  for (const turn of [-90, 90, 180]) {
    const a = turn * DEG;
    for (const y of [1.05, 2.2]) k.window(walls, 0.32, 0.42, [face(y) * Math.sin(a), y, face(y) * Math.cos(a)], turn);
  }

  const cap = k.part('cap', 0.55, 0.8, H);
  b.mesh(cap, new CylinderGeometry(1.06, 1.06, 0.1, 8), p.trim, [0, 0.05, 0], [0, 22.5, 0]);
  b.mesh(cap, new CylinderGeometry(0.62, 1.04, 0.55, 8), p.roofColor, [0, 0.36, 0], [0, 22.5, 0]);
  b.mesh(cap, new ConeGeometry(0.63, 0.6, 8), p.roofColor, [0, 0.93, 0], [0, 22.5, 0]);
  k.flag(cap, [0, 1.15, 0], 0.75);

  const hub = k.part('hub', 0.82, 1, 3.2);
  b.cylinder(hub, p.trim, 0.13, 0.9, [0, 0, 1.05], [90, 0, 0]);
  const sails = group(hub, 'sails', [0, 0, 1.42]);
  b.cylinder(sails, p.metal, 0.2, 0.2, [0, 0, 0.03], [90, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const arm = group(sails, 'arm');
    arm.rotation.z = i * 90 * DEG;
    b.box(arm, p.trim, [0.1, 2.15, 0.1], [0, 1.07, 0]);
    b.box(arm, p.walls === 'bone' ? 'paleSkin' : 'bone', [0.46, 1.5, 0.04], [0.27, 1.3, -0.02], [0, 12, 0]);
    for (const y of [0.55, 1.05, 1.55]) b.box(arm, p.trim, [0.52, 0.06, 0.08], [0.26, y, 0.01]);
    if (p.banner) b.box(arm, 'team', [0.46, 0.34, 0.07], [0.27, 1.88, 0], [0, 12, 0]);
  }
  // a quarter turn a cycle, which looks the same as it began
  k.movers.push((phase) => (sails.rotation.z = -phase * 90 * DEG));

  if (p.props) {
    const yard = k.part('yard', 0.1, 0.3);
    // sacks of flour by the door, and a millstone leaning on the wall
    for (const [x, z, r] of [[1.15, 1.25, 0.25], [1.5, 1.0, 0.24], [1.3, 1.12, 0.22]] as const) {
      const y = r === 0.22 ? 0.5 : 0.2;
      k.rock(yard, 'tawny', r, [x, y, z], 0.95);
      b.cone(yard, 'tawny', 0.1, 0.16, [x, y + r, z]);
    }
    b.cylinder(yard, 'fur', 0.42, 0.16, [-1.2, 0.4, 1.15], [72, -40, 0], 10);
  }
}

function mine(k: Kit): void {
  const { b, p } = k;
  const rock = p.roofColor;
  const mound = k.part('mound', 0, 0.4);
  for (const [x, z, r, sq] of [[0, -0.55, 1.65, 1.05], [-1.35, -0.25, 1.05, 1], [1.35, -0.3, 1.1, 0.9], [-0.7, -1.35, 0.95, 0.9], [0.8, -1.3, 1.0, 0.8]] as const) {
    k.rock(mound, rock, r, [x, 0.42 * r, z], sq, 360 * k.rand(3, x * 10));
  }

  // the timbered mouth of the tunnel
  const mouth = k.part('mouth', 0.3, 0.55);
  b.box(mouth, p.walls, [1.6, 1.35, 1.2], [0, 0.67, 0.55]);
  b.box(mouth, 'dark', [1.1, 1.08, 0.1], [0, 0.54, 1.14]);
  for (const s of [-1, 1]) {
    b.box(mouth, p.trim, [0.22, 1.3, 0.26], [s * 0.66, 0.65, 1.18], [0, 0, s * 4]);
    k.window(mouth, 0.16, 0.24, [s * 0.66, 0.92, 1.34]);
  }
  b.box(mouth, p.trim, [1.85, 0.26, 0.32], [0, 1.34, 1.18]);
  k.cloth(mouth, 0.36, 0.3, [0, 1.42, 1.38]);

  // the winding tower over the shaft
  const Y = 3.75;
  const tower = k.part('tower', 0.5, 0.85);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.rod(tower, p.trim, 0.09, [sx * 1.0, 0.7, -0.55 + sz * 0.75], [sx * 0.36, Y, -0.55 + sz * 0.3]);
    k.rod(tower, p.trim, 0.06, [sx * 0.72, 2.1, -1.1], [sx * 0.72, 2.1, 0]);
  }
  for (const z of [-1.03, -0.06]) {
    b.box(tower, p.trim, [1.45, 0.12, 0.1], [0, 2.15, z]);
    k.rod(tower, p.trim, 0.05, [-0.7, 2.15, z], [0.5, 3.1, z]);
    k.rod(tower, p.trim, 0.05, [0.7, 2.15, z], [-0.5, 3.1, z]);
  }
  for (const s of [-1, 1]) b.box(tower, p.trim, [0.95, 0.14, 0.14], [0, Y, -0.55 + s * 0.3]);
  k.rod(tower, 'dark', 0.035, [0.6, Y, -0.55], [0.6, 1.4, -0.55]);
  const top = k.part('winding', 0.85, 1, Y);
  const wheel = group(top, 'wheel', [0, 0.05, -0.55]);
  b.mesh(wheel, new TorusGeometry(0.62, 0.08, 4, 14), p.metal);
  for (const turn of [0, 90]) b.box(wheel, p.metal, [1.2, 0.09, 0.08], [0, 0, 0], [0, 0, turn]);
  b.cylinder(wheel, p.metal, 0.13, 0.8, [0, 0, 0], [90, 0, 0]);
  k.flag(top, [-0.4, 0.05, -0.25], 1.1);

  // the rails, and a cart that comes and goes when there's work
  const track = k.part('track', 0.55, 0.65);
  for (const s of [-1, 1]) b.box(track, p.metal, [0.07, 0.07, 1.5], [s * 0.3, 0.09, 1.95]);
  for (let i = 0; i < 4; i++) b.box(track, p.trim, [0.85, 0.06, 0.13], [0, 0.04, 1.4 + 0.38 * i]);
  const cart = group(k.part('carts', 0.8, 0.9), 'cart');
  b.box(cart, p.metal, [0.66, 0.34, 0.74], [0, 0.42, 0]);
  b.box(cart, p.trim, [0.74, 0.07, 0.82], [0, 0.6, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(cart, 'dark', 0.13, 0.08, [sx * 0.3, 0.2, sz * 0.22], [0, 0, 90]);
  const ore: Mesh[] = [];
  for (const [x, z, r] of [[-0.14, 0.14, 0.2], [0.15, 0.05, 0.22], [-0.04, -0.18, 0.21]] as const) ore.push(k.rock(cart, 'gold', r, [x, 0.66, z]));
  k.movers.push((phase, work) => {
    cart.position.z = 2.2 - 1.15 * work * (0.5 - 0.5 * Math.cos(phase * TAU));
    // empty on its way in, full on its way out
    const u = phase - Math.floor(phase);
    for (const o of ore) o.visible = work === 0 || u >= 0.5 || u === 0;
    wheel.rotation.z = -work * phase * 90 * DEG;
  });

  if (p.props) {
    const yard = k.part('yard', 0.1, 0.3);
    for (const [x, z, r, ramp] of [[1.5, 1.1, 0.34, rock], [1.85, 0.9, 0.26, 'gold'], [1.35, 1.45, 0.22, 'gold'], [1.75, 1.3, 0.24, rock]] as const) k.rock(yard, ramp, r, [x, 0.6 * r, z]);
    b.cylinder(yard, p.trim, 0.26, 0.55, [-1.45, 0.28, 1.15]);
    b.cylinder(yard, p.metal, 0.28, 0.07, [-1.45, 0.42, 1.15]);
    // a pick against the barrel
    k.rod(yard, 'wood', 0.035, [-1.15, 0, 1.45], [-1.3, 0.75, 1.25]);
    k.rod(yard, p.metal, 0.045, [-1.6, 0.62, 1.4], [-1.02, 0.8, 1.1]);
  }
}

function forge(k: Kit): void {
  const { b, p } = k;
  const X = -0.65;
  const kiln = group(k.part('kiln', 0, 0.6), 'kiln', [X, 0, -0.1]);
  k.lathe(kiln, p.walls, [[0, 0], [1.3, 0], [1.42, 0.6], [1.35, 1.25], [1.0, 1.95], [0.58, 2.55], [0.42, 3.1], [0.42, 3.7], [0, 3.7]], 10);
  const band = (r: number, y: number, h = 0.13) => b.cylinder(kiln, p.metal, r, h, [0, y, 0], [0, 0, 0], 10);
  band(1.44, 0.1, 0.2);
  band(1.41, 1.15);
  band(0.88, 2.17);
  band(0.52, 3.68, 0.18);
  b.cylinder(kiln, 'dark', 0.36, 0.05, [0, 3.77, 0]);
  k.chimneySmoke(kiln, [0, 3.8, 0], 'dark');
  // vents around its shoulders
  for (const turn of [-60, 0, 60, 120, 180, 240]) k.window(kiln, 0.2, 0.2, [1.18 * Math.sin(turn * DEG), 1.55, 1.18 * Math.cos(turn * DEG)], turn);

  const hearth = group(k.part('hearth', 0.5, 0.7), 'hearth', [X, 0, 1.28]);
  b.box(hearth, 'fur', [1.15, 1.0, 0.4], [0, 0.5, 0]);
  b.box(hearth, 'fur', [0.8, 0.2, 0.4], [0, 1.08, 0]);
  b.box(hearth, 'dark', [0.75, 0.72, 0.1], [0, 0.44, 0.18]);
  const glow = b.box(hearth, p.light, [0.66, 0.42, 0.06], [0, 0.3, 0.22]);
  k.fire(hearth, 0.2, [0, 0.12, 0.3]);
  k.movers.push((_, work, lights) => {
    glow.visible = lights > 0;
    glow.scale.y = 1 + 0.5 * work;
    glow.position.y = 0.3 + 0.1 * work;
  });

  // the smithy's open shed beside it
  const shed = k.part('shed', 0.55, 0.8);
  for (const x of [0.95, 2.1]) for (const z of [-0.95, 0.85]) b.box(shed, p.trim, [0.13, z > 0 ? 1.45 : 1.85, 0.13], [x, z > 0 ? 0.72 : 0.92, z]);
  b.box(shed, p.walls, [1.2, 0.95, 0.14], [1.55, 0.47, -0.95]);
  b.box(shed, p.roofColor, [1.8, 0.12, 2.3], [1.4, 1.75, -0.05], [12, 0, 0]);
  b.box(shed, p.trim, [1.85, 0.12, 0.12], [1.4, 1.5, 1.08]);
  k.cloth(shed, 0.4, 0.3, [2.0, 1.5, 1.18]);

  // a trip hammer over the anvil: lifted slowly, dropped fast
  const tools = k.part('tools', 0.8, 0.95);
  b.taper(tools, 'hair', 0.24, 0.28, 0.35, [1.4, 0.17, 0.8]);
  b.box(tools, 'steel', [0.6, 0.16, 0.26], [1.4, 0.43, 0.8]);
  b.cone(tools, 'steel', 0.12, 0.3, [1.02, 0.44, 0.8], [0, 0, 90]);
  b.box(tools, p.trim, [0.14, 0.75, 0.3], [1.98, 0.37, 0.8]);
  const arm = group(tools, 'hammer', [1.98, 0.75, 0.8]);
  b.box(arm, 'wood', [0.95, 0.09, 0.1], [-0.35, 0, 0]);
  b.box(arm, p.metal, [0.24, 0.36, 0.28], [-0.58, -0.02, 0]);
  const hot = b.box(tools, p.light, [0.26, 0.07, 0.12], [1.4, 0.54, 0.8]);
  k.movers.push((phase, work, lights) => {
    const u = phase - Math.floor(phase);
    const lift = u < 0.7 ? Math.sin((u / 0.7) * (Math.PI / 2)) : Math.max(0, 1 - (u - 0.7) / 0.15);
    arm.rotation.z = -(work > 0 ? 4 + 38 * lift : 30) * DEG;
    hot.visible = work > 0 && lights > 0;
  });
  k.flag(k.part('mast', 0.9, 1, 1.95), [2.0, -0.05, -0.8], 1.0);

  if (p.props) {
    const yard = k.part('yard', 0.1, 0.3);
    for (const [x, z, r] of [[-1.95, 0.95, 0.32], [-2.2, 0.55, 0.26], [-1.65, 1.35, 0.24]] as const) k.rock(yard, 'dark', r, [x, 0.5 * r, z]);
    b.cylinder(yard, 'wood', 0.24, 0.45, [0.4, 0.22, 1.6]);
    b.cylinder(yard, 'blue', 0.2, 0.04, [0.4, 0.45, 1.6]);
  }
}

function temple(k: Kit): void {
  const { b, p } = k;
  const steps = k.part('steps', 0, 0.25);
  const STEP = 0.2;
  for (let i = 0; i < 3; i++) b.box(steps, p.trim, [4.0 - 0.36 * i, STEP, 3.7 - 0.36 * i], [0, STEP * (i + 0.5), 0]);
  // a broad stair up the front
  for (let i = 0; i < 3; i++) b.box(steps, p.walls, [1.4, STEP * (3 - i), 0.24], [0, (STEP * (3 - i)) / 2, 1.62 + 0.24 * i]);

  const floor = 3 * STEP;
  const H = 1.85;
  const hall = k.part('hall', 0.22, 0.5, floor);
  b.box(hall, p.walls, [1.9, H, 1.75], [0, H / 2, -0.2]);
  b.box(hall, p.metal, [0.95, 1.4, 0.1], [0, 0.7, 0.68]);
  b.box(hall, 'dark', [0.75, 1.28, 0.1], [0, 0.64, 0.71]);
  const shine = b.box(hall, p.light, [0.6, 1.15, 0.08], [0, 0.58, 0.75]);
  k.movers.push((_, work, lights) => {
    shine.visible = lights > 0;
    shine.scale.x = 0.55 + 0.45 * work;
  });

  const columns = k.part('columns', 0.35, 0.65, floor);
  const [hx, hz] = [1.42, 1.25];
  const spots: [number, number][] = [];
  for (const x of [-hx, -hx / 2.4, hx / 2.4, hx]) spots.push([x, hz], [x, -hz]);
  for (const x of [-hx, hx]) spots.push([x, -hz / 3], [x, hz / 3]);
  for (const [x, z] of spots) {
    b.cylinder(columns, p.walls, 0.15, H, [x, H / 2, z]);
    for (const y of [0.06, H - 0.07]) b.box(columns, p.trim, [0.42, 0.14, 0.42], [x, y, z]);
  }

  const roof = k.part('roof', 0.65, 0.88, floor + H);
  b.box(roof, p.walls, [3.35, 0.24, 3.0], [0, 0.12, 0]);
  b.box(roof, p.metal, [3.42, 0.08, 3.07], [0, 0.26, 0]);
  b.mesh(roof, gable(3.3, 0.86, 2.94), p.walls, [0, 0.28, 0]);
  const slope = Math.atan2(0.92, 1.75);
  for (const s of [-1, 1]) b.box(roof, p.roofColor, [1.98, 0.12, 3.15], [s * 0.88, 0.78, 0], [0, 0, (-s * slope) / DEG]);
  b.cylinder(roof, p.metal, 0.24, 0.1, [0, 0.62, 1.5], [90, 0, 0], 10);
  for (const s of [-1, 1]) k.cloth(columns, 0.34, 0.85, [s * 1.0, H - 0.1, hz + 0.05]);

  // the sign of its god over the ridge
  const sign = group(k.part('sign', 0.9, 1, floor + H + 1.25), 'floating');
  b.mesh(sign, new OctahedronGeometry(0.24, 0), p.light).scale.y = 1.4;
  const halo = b.mesh(sign, new TorusGeometry(0.44, 0.05, 4, 12), p.metal, [0, 0, 0], [90, 0, 0]);
  k.movers.push((phase, work, lights) => {
    sign.visible = lights > 0;
    sign.position.y = 0.45 + 0.2 * work + 0.05 * Math.sin(phase * TAU);
    sign.rotation.y = phase * 90 * DEG;
    sign.scale.setScalar(1 + 0.4 * work);
    halo.visible = work > 0;
  });

  if (p.props) {
    const yard = k.part('yard', 0.7, 0.85);
    for (const s of [-1, 1]) k.brazier(yard, s * 1.15, 2.15, 0.65);
  }
}

function portal(k: Kit): void {
  const { b, p } = k;
  const dais = k.part('dais', 0, 0.2);
  b.cylinder(dais, p.trim, 2.1, 0.2, [0, 0.1, 0], [0, 0, 0], 10);
  b.cylinder(dais, p.walls, 1.75, 0.2, [0, 0.3, 0], [0, 0, 0], 10);
  b.box(dais, p.walls, [1.3, 0.2, 0.6], [0, 0.1, 2.0]);

  const R = 1.55;
  const Y = 2.05;
  const N = 14;
  const ring = k.part('ring', 0.15, 0.75, 0.3);
  const stones = group(ring, 'stones', [0, Y - 0.3, 0]);
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU;
    const at = (r: number, z: number): V3 => [r * Math.cos(a), r * Math.sin(a), z];
    const big = i % 2 === 0;
    b.box(stones, big ? p.walls : p.trim, [big ? 0.52 : 0.42, 0.7, big ? 0.6 : 0.5], at(R, 0), [0, 0, a / DEG]);
    if (!big) continue;
    // a rune on both faces
    for (const s of [-1, 1]) {
      const rune = b.box(stones, p.light, [0.22, 0.22, 0.06], at(R, s * 0.31), [0, 0, a / DEG + 45]);
      rune.name = 'glow';
      k.lights.push({ pane: rune, hash: k.rand(4, i) });
    }
  }
  for (const s of [-1, 1]) {
    b.box(ring, p.trim, [0.55, 1.0, 0.85], [s * 1.35, 0.45, 0]);
    b.box(ring, p.metal, [0.62, 0.12, 0.92], [s * 1.35, 0.95, 0]);
    k.cloth(ring, 0.32, 0.4, [s * 1.35, 0.88, 0.5]);
  }

  const crown = k.part('crown', 0.78, 0.95, Y + R + 0.2);
  b.box(crown, p.metal, [0.75, 0.28, 0.7], [0, 0.05, 0]);
  for (const s of [-1, 0, 1]) b.cone(crown, p.metal, 0.14, s === 0 ? 0.6 : 0.42, [s * 0.32, s === 0 ? 0.45 : 0.3, 0], [0, 0, -s * 22]);

  // the magic: a dark well with arms of light spiralling in, small while it sleeps
  const swirl = group(k.part('magic', 0.95, 1, 0), 'swirl', [0, Y, 0]);
  b.cylinder(swirl, p.roofColor, 1.27, 0.06, [0, 0, 0], [90, 0, 0], 16);
  const arms = group(swirl, 'arms');
  for (let arm = 0; arm < 4; arm++) {
    for (let i = 0; i < 6; i++) {
      const r = 0.22 + 0.18 * i;
      const a = (arm / 4) * TAU + i * 0.33;
      b.box(arms, p.light, [0.3, 0.3 - 0.028 * i, 0.14], [r * Math.cos(a), r * Math.sin(a), 0], [0, 0, a / DEG + 55]);
    }
  }
  b.mesh(arms, new OctahedronGeometry(0.26, 0), p.light);
  k.movers.push((phase, work, lights) => {
    swirl.visible = lights > 0;
    swirl.scale.set(0.5 + 0.5 * work, 0.5 + 0.5 * work, 1);
    arms.rotation.z = phase * 90 * DEG;
  });

  // shards adrift around the ring
  const shards = k.part('shards', 0.9, 1);
  for (let i = 0; i < 5; i++) {
    const a = (200 - i * 55) * DEG;
    const shard = b.mesh(shards, new OctahedronGeometry(0.15 + 0.05 * k.rand(5, i), 0), i % 2 ? p.light : p.walls);
    const [x, y, z] = [2.1 * Math.cos(a), Y + 0.2 + 1.9 * Math.sin(a), 0.5 * (k.rand(6, i) - 0.5)];
    k.movers.push((phase, work, lights) => {
      shard.visible = lights > 0;
      shard.position.set(x, y + (0.07 + 0.08 * work) * Math.sin((phase + i / 5) * TAU), z);
      shard.rotation.y = phase * 90 * DEG;
    });
  }

  if (p.props) {
    const yard = k.part('yard', 0.1, 0.3);
    for (const s of [-1, 1]) {
      b.taper(yard, p.trim, 0.13, 0.24, 1.0, [s * 1.95, 0.5, 1.25]);
      const tip = b.mesh(yard, new OctahedronGeometry(0.19, 0), p.light, [s * 1.95, 1.2, 1.25]);
      k.movers.push((phase, _, lights) => {
        tip.visible = lights > 0;
        tip.position.y = 1.2 + 0.04 * Math.sin(phase * TAU);
      });
    }
  }
}

function hatchery(k: Kit): void {
  const { b, p } = k;
  // slime spread over the ground
  const creep = k.part('creep', 0, 0.1);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    b.cylinder(creep, p.roofColor, 0.75 + 0.3 * k.rand(7, i), 0.06, [1.45 * Math.sin(a), 0.03, 1.45 * Math.cos(a)], [0, 40 * i, 0], 7);
  }

  const mound = k.part('mound', 0.05, 0.6);
  const flesh = group(mound, 'flesh');
  k.lathe(flesh, p.walls, [[1.75, 0], [1.72, 0.4], [1.5, 0.95], [1.15, 1.5], [0.82, 1.95], [0.78, 2.2], [0.6, 2.25], [0.45, 1.9], [0, 1.85]], 11);
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * TAU;
    k.rock(flesh, i % 2 ? p.walls : p.roofColor, 0.5 + 0.15 * k.rand(8, i), [1.35 * Math.sin(a), 0.55, 1.35 * Math.cos(a)], 0.9, 50 * i);
  }
  const brood = b.mesh(flesh, new SphereGeometry(0.56, 8, 5), p.light, [0, 1.98, 0]);
  brood.scale.y = 0.6;
  // the maw it lets its young out of
  const maw = group(flesh, 'maw', [0, 0.55, 1.62]);
  b.mesh(maw, new SphereGeometry(0.62, 9, 6), p.roofColor).scale.z = 0.5;
  b.mesh(maw, new SphereGeometry(0.46, 9, 6), 'dark', [0, -0.03, 0.14]).scale.z = 0.5;
  const throat = b.mesh(maw, new SphereGeometry(0.24, 7, 5), p.light, [0, -0.08, 0.3]);
  throat.scale.z = 0.5;
  for (const x of [-0.27, 0, 0.27]) {
    b.cone(maw, p.trim, 0.08, 0.3, [x, 0.33 - Math.abs(x) * 0.3, 0.33], [180, 0, 0]);
    if (x !== 0) b.cone(maw, p.trim, 0.08, 0.26, [x, -0.36, 0.33]);
  }
  k.movers.push((phase, work, lights) => {
    // breathes, harder when it's breeding
    const s = (0.025 + 0.035 * work) * Math.sin(phase * TAU);
    flesh.scale.set(1 + s, 1 - 0.7 * s, 1 + s);
    brood.visible = throat.visible = lights > 0;
    brood.position.y = 1.98 + 0.12 * work + 2 * s;
    throat.scale.setScalar(0.8 + 0.5 * work);
  });
  k.chimneySmoke(mound, [0, 2.25, 0], p.light);

  // ribs arching up around it
  const ribs = k.part('ribs', 0.5, 0.9);
  for (let i = 0; i < 6; i++) {
    const g = group(ribs, 'rib', [0, 0, 0], 60 * i + 30);
    const pts: V3[] = [[0, 0.1, 1.85], [0, 1.0, 2.05], [0, 1.95, 1.75], [0, 2.7, 1.15]];
    for (let j = 0; j < 2; j++) {
      k.rod(g, p.trim, 0.14 - 0.03 * j, pts[j], pts[j + 1]);
      k.rock(g, p.trim, 0.15 - 0.03 * j, pts[j + 1], 1);
    }
    const [a, z] = [new Vector3(...pts[2]), new Vector3(...pts[3])];
    const claw = b.cone(g, p.trim, 0.11, a.distanceTo(z), a.clone().add(z).multiplyScalar(0.5).toArray());
    claw.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), z.sub(a).normalize());
  }

  const sacs = k.part('sacs', 0.6, 0.85);
  const egg = (x: number, z: number, r: number, ramp: RampName, i: number) => {
    const g = group(sacs, 'egg', [x, 0, z]);
    b.mesh(g, new SphereGeometry(r, 7, 6), ramp, [0, 0.95 * r, 0]).scale.y = 1.3;
    b.cylinder(g, p.roofColor, 1.15 * r, 0.12, [0, 0.06, 0], [0, 0, 0], 7);
    k.movers.push((phase, work) => {
      const s = 1 + (0.03 + 0.09 * work) * Math.sin((phase + i / 5) * TAU);
      g.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    });
  };
  if (p.banner) for (const [i, s] of [-1, 1].entries()) egg(s * 1.12, 1.85, 0.36, 'team', i);
  if (p.props) {
    egg(-1.95, 1.0, 0.3, p.light, 2);
    egg(2.0, 0.95, 0.27, p.light, 3);
    egg(1.65, -1.5, 0.32, p.light, 4);
    egg(-1.6, -1.55, 0.27, p.light, 5);
  }
}

function mushroomHouse(k: Kit): void {
  const { b, p } = k;
  const stem = k.part('stem', 0, 0.45);
  k.lathe(stem, p.walls, [[0, 0], [1.2, 0], [1.22, 0.35], [1.05, 0.9], [0.88, 1.5], [0.9, 2.0], [0, 2.0]], 10);
  k.door(stem, 0.6, 0.95, [0, 0, 1.1]);
  b.cylinder(stem, p.trim, 0.42, 0.18, [0, 0.95, 1.09], [90, 0, 0], 10);
  for (const turn of [-62, 62, 180]) k.window(stem, 0.42, 0.42, [0.98 * Math.sin(turn * DEG), 1.05, 0.98 * Math.cos(turn * DEG)], turn, true);

  const cap = k.part('cap', 0.45, 0.8, 1.72);
  const [R, squash] = [2.05, 0.8];
  k.lathe(cap, 'paleSkin', [[0.8, 0.12], [1.92, 0]], 12);
  k.lathe(cap, p.roofColor, [[1.9, -0.06], [R, 0.05], [2.02, 0.3], [1.8, 0.75], [1.4, 1.2], [0.8, 1.52], [0, 1.64]], 12);
  // pale spots over it, lying on the cap
  for (const [turn, up, r] of [[10, 34, 0.34], [-42, 22, 0.26], [58, 26, 0.3], [105, 42, 0.32], [-95, 38, 0.34], [150, 24, 0.28], [-150, 36, 0.32], [195, 60, 0.26], [-35, 60, 0.3]] as const) {
    const [a, e] = [turn * DEG, up * DEG];
    const n = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const spot = b.mesh(cap, new CylinderGeometry(0.8 * r, r, 0.14, 8), p.walls === p.roofColor ? 'bone' : p.walls, [n.x * 1.98, n.y * R * squash + 0.02, n.z * 1.98]);
    spot.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(n.x, n.y / squash, n.z).normalize());
  }
  // a dormer under the brim of its own little roof
  const dormer = group(cap, 'dormer', [0.75, 0.62, 1.5], 24);
  b.box(dormer, p.walls, [0.6, 0.6, 0.7], [0, 0.1, 0]);
  k.window(dormer, 0.3, 0.3, [0, 0.1, 0.37], 0, true);
  b.mesh(dormer, gable(0.9, 0.38, 0.95), p.trim, [0, 0.38, 0]);

  const flue = k.part('flue', 0.8, 0.92, 2.7);
  b.cylinder(flue, 'fur', 0.17, 0.9, [-1.0, 0.45, -0.2]);
  b.cylinder(flue, 'fur', 0.24, 0.14, [-1.0, 0.88, -0.2]);
  k.chimneySmoke(flue, [-1.0, 0.98, -0.2]);
  // tall enough to clear the far side of the cap, seen from above
  k.flag(k.part('mast', 0.9, 1, 3.3), [0, 0, 0], 1.35);

  // spores drift off it while it's busy
  const spores = k.part('spores', 0.95, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.4;
    const spore = b.mesh(spores, new OctahedronGeometry(0.1, 0), p.light);
    k.movers.push((phase, work, lights) => {
      const u = (phase + i / 6) % 1;
      spore.visible = work > 0 && lights > 0;
      spore.position.set((1.9 + 0.3 * u) * Math.sin(a), 1.55 - 1.2 * u, (1.9 + 0.3 * u) * Math.cos(a));
    });
  }

  if (p.props) {
    const yard = k.part('yard', 0.3, 0.55);
    for (const [i, [x, z, h]] of ([[-1.55, 1.35, 0.7], [-1.95, 0.95, 0.42], [1.7, 1.25, 0.5], [1.75, -1.2, 0.65]] as const).entries()) {
      b.taper(yard, p.walls, 0.35 * h * 0.4, 0.35 * h * 0.6, h, [x, h / 2, z]);
      const top = b.dome(yard, p.banner ? 'team' : p.roofColor, 0.52 * h, [x, 0.85 * h, z]);
      top.scale.y = 0.8;
      if (i === 2) b.dome(yard, p.light, 0.3 * h, [x, 0.98 * h, z]);
    }
    for (let i = 0; i < 3; i++) b.cylinder(yard, 'fur', 0.26, 0.06, [0.08 * (i % 2 ? -1 : 1), 0.03, 1.45 + 0.42 * i], [0, 30 * i, 0], 7);
  }
}

function skullCave(k: Kit): void {
  const { b, p } = k;
  const bone = p.walls;
  // the rock it lies against
  const rocks = k.part('rocks', 0, 0.35);
  for (const [x, z, r] of [[0, -1.25, 1.35], [-1.45, -0.75, 1.0], [1.45, -0.8, 1.05], [-1.85, 0.2, 0.6], [1.9, 0.15, 0.55]] as const) k.rock(rocks, p.roofColor, r, [x, 0.4 * r, z], 1, 360 * k.rand(9, x * 10));

  const jaw = k.part('jaw', 0.1, 0.35);
  b.box(jaw, 'dark', [1.7, 0.05, 1.5], [0, 0.03, 1.15]);
  for (const s of [-1, 1]) {
    b.box(jaw, bone, [0.34, 0.42, 1.6], [s * 1.0, 0.21, 1.15], [0, -s * 12, 0]);
    for (let i = 0; i < 3; i++) b.cone(jaw, p.trim, 0.11, 0.34, [s * (1.0 - 0.09 * i), 0.56, 0.95 + 0.4 * i]);
  }
  b.box(jaw, bone, [1.45, 0.3, 0.36], [0, 0.15, 1.95]);

  const face = k.part('face', 0.25, 0.65);
  b.box(face, 'dark', [1.7, 1.2, 0.2], [0, 0.6, 0.55]);
  for (const s of [-1, 1]) b.box(face, bone, [0.36, 1.25, 1.1], [s * 1.02, 0.65, 0.3]);
  // light from deep inside
  const deep = b.box(face, p.light, [0.95, 0.65, 0.06], [0, 0.33, 0.67]);
  // the upper jaw and its teeth
  b.box(face, bone, [1.85, 0.42, 1.3], [0, 1.36, 0.75]);
  for (let i = 0; i < 6; i++) {
    const fang = i === 1 || i === 4;
    const h = fang ? 0.5 : 0.26;
    b.cone(face, p.trim === bone ? bone : p.trim, 0.14, h, [-0.72 + 0.288 * i, 1.17 - h / 2, 1.27], [180, 0, 0]);
  }

  const skull = k.part('skull', 0.55, 0.85, 1.5);
  const cranium = b.mesh(skull, new SphereGeometry(1.55, 10, 8), bone, [0, 0.95, -0.15]);
  cranium.scale.set(1, 0.9, 1.02);
  const eyes: Mesh[] = [];
  for (const s of [-1, 1]) {
    b.mesh(skull, new IcosahedronGeometry(0.42, 0), bone, [s * 1.0, 0.18, 0.95]).scale.y = 0.75; // cheekbone
    const socket = group(skull, 'socket', [s * 0.62, 0.72, 1.22], s * 18);
    b.cylinder(socket, bone, 0.55, 0.3, [0, 0, 0], [90, 0, 0], 9);
    b.cylinder(socket, 'dark', 0.43, 0.32, [0, 0, 0.03], [90, 0, 0], 9);
    eyes.push(b.mesh(socket, new OctahedronGeometry(0.2, 0), p.light, [0, 0, 0.2]));
    // a scowling brow
    b.box(socket, bone, [0.95, 0.24, 0.34], [0, 0.5, 0.12], [0, 0, s * 16]);
  }
  for (const s of [-1, 1]) b.box(skull, 'dark', [0.13, 0.34, 0.2], [s * 0.1, 0.22, 1.36], [0, 0, s * 20]);
  k.movers.push((phase, work, lights) => {
    deep.visible = lights > 0;
    deep.scale.set(0.75 + 0.45 * work, 0.8 + 0.5 * work + 0.08 * Math.sin(phase * TAU), 1);
    deep.position.y = 0.33 * deep.scale.y;
    for (const eye of eyes) {
      eye.visible = lights > 0;
      eye.scale.setScalar(1 + 0.55 * work + 0.12 * Math.sin(phase * TAU));
    }
  });

  const horns = k.part('horns', 0.85, 0.95, 2.9);
  const horn: RampName = p.trim === bone ? 'hair' : p.trim;
  for (const s of [-1, 1]) {
    k.rod(horns, horn, 0.26, [s * 1.05, -0.05, -0.1], [s * 1.8, 0.25, 0.05], 7);
    k.rock(horns, horn, 0.26, [s * 1.8, 0.25, 0.05], 1);
    b.cone(horns, horn, 0.24, 0.95, [s * 1.95, 0.72, 0.12], [8, 0, -s * 16]);
  }
  // smoke seeps out of a crack in the crown
  b.box(horns, 'dark', [0.1, 0.1, 0.8], [0.15, 0.93, -0.2], [0, 25, 0]);
  k.chimneySmoke(horns, [0.1, 0.95, -0.2], 'dark');

  const yard = k.part('yard', 0.7, 0.9);
  if (p.banner) {
    // the owner's cloths on poles either side of the mouth
    for (const s of [-1, 1]) {
      k.rod(yard, 'hair', 0.05, [s * 1.7, 0, 1.45], [s * 1.7, 1.75, 1.45]);
      k.cloth(yard, 0.42, 0.75, [s * 1.7, 1.65, 1.52]);
    }
  }
  if (p.props) {
    for (const s of [-1, 1]) k.brazier(yard, s * 1.2, 2.25, 0.4);
    k.rod(yard, 'bone', 0.05, [1.75, 0.06, 1.95], [2.15, 0.06, 1.6]);
    k.rock(yard, 'bone', 0.17, [-1.85, 0.14, 1.9], 1);
  }
}

function gearWorkshop(k: Kit): void {
  const { b, p } = k;
  const [W, D, H] = [3.5, 2.3, 2.0];
  const walls = k.part('walls', 0, 0.5);
  b.box(walls, p.walls, [W, H, D], [0, H / 2, 0]);
  b.box(walls, 'fur', [W + 0.12, 0.25, D + 0.12], [0, 0.125, 0]);
  b.box(walls, p.trim, [W + 0.1, 0.14, D + 0.1], [0, H - 0.07, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(walls, p.trim, [0.2, H, 0.2], [(sx * W) / 2, H / 2, (sz * D) / 2]);
  k.door(walls, 0.75, 0.95, [1.15, 0, D / 2 + 0.02]);
  for (const x of [-1.1, 0, 1.1]) k.window(walls, 0.5, 0.7, [x, 1.1, -D / 2], 180);
  for (const z of [-0.55, 0.55]) k.window(walls, 0.42, 0.6, [-W / 2, 1.1, z], -90);

  // a saw-toothed roof, glazed on its steep sides
  const roof = k.part('roof', 0.5, 0.72, H);
  const n = 3;
  const w = W / n;
  const tooth = new Shape();
  tooth.moveTo(-w / 2, 0);
  tooth.lineTo(w / 2, 0);
  tooth.lineTo(w / 2, 0.75);
  tooth.closePath();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w;
    b.mesh(roof, new ExtrudeGeometry(tooth, { depth: D, bevelEnabled: false }).translate(0, 0, -D / 2), p.walls, [x, 0, 0]);
    b.box(roof, p.roofColor, [Math.hypot(w, 0.75) + 0.1, 0.1, D + 0.2], [x, 0.4, 0], [0, 0, Math.atan2(0.75, w) / DEG]);
    for (const z of [-0.55, 0.55]) k.window(roof, 0.75, 0.32, [x + w / 2 + 0.01, 0.45, z], 90);
  }

  const stack = k.part('stack', 0.6, 0.85, H);
  for (const [x, z, h] of [[-1.35, -0.75, 1.75], [-0.75, -0.85, 1.35]] as const) {
    b.cylinder(stack, p.metal, 0.2, h, [x, h / 2, z]);
    for (const y of [0.6 * h, h]) b.cylinder(stack, p.trim, 0.26, 0.13, [x, y, z]);
    k.chimneySmoke(stack, [x, h + 0.08, z]);
  }
  k.flag(stack, [1.6, 0.6, -0.9], 1.0);

  // the cogs: a big one driving a small one on the front, and a third on the side
  const works = k.part('works', 0.85, 1);
  const front = D / 2 + 0.14;
  const [R, r, up] = [0.95, 0.95 * (8 / 12), 32];
  const from: V3 = [-0.7, 1.12, front];
  const to: V3 = [from[0] + (R + r) * 1.02 * Math.cos(up * DEG), from[1] + (R + r) * 1.02 * Math.sin(up * DEG), front];
  const big = k.cog(works, p.metal, R, 12, 6, from, up);
  const small = k.cog(works, p.metal === 'steel' ? 'bronze' : 'steel', r, 8, 4, to, up + 180 - 180 / 8);
  const side = k.cog(group(works, 'side', [W / 2 + 0.14, 1.05, 0], 90), p.metal, 0.85, 12, 6, [0, 0, 0]);
  // a beam engine nodding on the roof, its rod plunging into it
  const beam = group(works, 'beam', [0.35, H + 1.5, 0.35]);
  b.box(works, p.trim, [0.18, 1.3, 0.22], [0.35, H + 0.85, 0.35]);
  b.box(beam, p.metal, [1.7, 0.18, 0.18]);
  for (const s of [-1, 1]) b.box(beam, p.trim, [0.2, 0.34, 0.26], [s * 0.8, 0, 0]);
  const plunger = b.cylinder(works, p.metal, 0.07, 1.1, [1.12, H + 0.95, 0.35]);
  k.movers.push((phase, work) => {
    // the teeth pass at the same speed; over the two cycles of a loop each comes round to a spoke
    big.rotation.z = side.rotation.z = -work * phase * 30 * DEG;
    small.rotation.z = work * phase * 45 * DEG;
    const nod = 14 * Math.sin(phase * TAU) * work;
    beam.rotation.z = nod * DEG;
    plunger.position.y = H + 0.95 + 0.8 * Math.sin(nod * DEG);
  });
  k.cloth(walls, 0.4, 0.55, [-W / 2 - 0.04, H - 0.15, 0], -90);

  if (p.props) {
    const yard = k.part('yard', 0.1, 0.3);
    b.box(yard, 'wood', [0.55, 0.5, 0.55], [-1.95, 0.25, 1.3], [0, 15, 0]);
    b.box(yard, p.trim, [0.59, 0.09, 0.59], [-1.95, 0.25, 1.3], [0, 15, 0]);
    const spare = k.cog(yard, p.metal, 0.4, 8, 4, [-1.3, 0.42, 1.6]);
    spare.rotation.x = -18 * DEG;
    b.cylinder(yard, 'leather', 0.24, 0.55, [2.05, 0.28, 0.95]);
    b.cylinder(yard, p.metal, 0.26, 0.07, [2.05, 0.4, 0.95]);
  }
}

const BUILDERS: Record<LandmarkType, (k: Kit) => void> = { windmill, mine, forge, temple, portal, hatchery, mushroomHouse, skullCave, gearWorkshop };

/** How it goes up: inside a scaffold, between pillars of light, or growing out of the ground. */
const RAISED: Record<LandmarkType, 'scaffold' | 'light' | 'grown'> = {
  windmill: 'scaffold',
  mine: 'scaffold',
  forge: 'scaffold',
  temple: 'scaffold',
  portal: 'light',
  hatchery: 'grown',
  mushroomHouse: 'grown',
  skullCave: 'light',
  gearWorkshop: 'scaffold',
};

/** What the scaffold stands around: half its width and depth, and its height. */
const FRAMES: Record<LandmarkType, V3> = {
  windmill: [1.35, 1.35, 3.1],
  mine: [1.3, 1.3, 3.6],
  forge: [2.05, 1.5, 2.4],
  temple: [1.95, 1.8, 2.5],
  portal: [1.9, 1.0, 2.4],
  hatchery: [1.6, 1.6, 2],
  mushroomHouse: [1.5, 1.5, 2],
  skullCave: [1.75, 1.6, 2],
  gearWorkshop: [1.95, 1.4, 2.3],
};

function buildScaffold(k: Kit, parent: Group): Group | null {
  const { type, light } = k.p;
  if (RAISED[type] === 'grown') return null;
  const g = group(parent, 'scaffold');
  const [w, d, h] = FRAMES[type];
  const lit = RAISED[type] === 'light';
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.b.cylinder(g, lit ? light : 'wood', 0.04, h, [sx * w, h / 2, sz * d], [0, 0, 0], 5);
      if (lit) k.b.mesh(g, new IcosahedronGeometry(0.1, 0), light, [sx * w, h, sz * d]);
    }
  }
  if (lit) return g;
  for (let y = 0.95; y <= h; y += 1) {
    for (const s of [-1, 1]) {
      k.b.mesh(g, new BoxGeometry(2 * w, 0.06, 0.16), 'wood', [0, y, s * d]);
      k.b.mesh(g, new BoxGeometry(0.16, 0.06, 2 * d), 'wood', [s * w, y, 0]);
    }
  }
  return g;
}

export function buildLandmark(p: LandmarkParams, mats: MaterialLibrary): Landmark {
  const b = new PartBuilder(mats);
  const root = new Group();
  root.name = 'landmark';
  const body = group(root, 'body');
  const scaled = group(body, 'scaled');
  scaled.scale.set(p.size, p.size * p.height, p.size);
  const lean = group(scaled, 'lean');

  const k = new Kit(b, p, lean);
  BUILDERS[p.type](k);
  const [w, d] = FRAMES[p.type];
  const rubble = Array.from({ length: 10 }, (_, i) => {
    const r = 0.42 + 0.36 * k.rand(20, i);
    const a = (i / 10) * TAU;
    const out = i % 2 ? 0.75 : 0.35;
    const ramp = [p.walls, p.trim, p.roofColor][i % 3];
    const mesh = b.mesh(scaled, new IcosahedronGeometry(r, 0), ramp, [out * w * Math.sin(a), 0, out * d * Math.cos(a)], [0, 360 * k.rand(21, i), 0]);
    mesh.name = 'rubble';
    return { mesh, r };
  });
  return { root, body, lean, parts: k.parts, lights: k.lights, movers: k.movers, smoke: k.smoke, flags: k.flags, scaffold: buildScaffold(k, scaled), rubble };
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function applyLandmarkPose(lm: Landmark, pose: LandmarkPose): void {
  const build = pose.build ?? 1;
  const collapse = pose.collapse ?? 0;
  const settle = 1 - 0.6 * (pose.ruin ?? 0);
  const [sx, sz] = pose.shake ?? [0, 0];
  lm.body.position.set(sx, 0, sz);

  // the walls crumble to stumps; what stood on them goes first, from the top down
  const height = (1 - 0.82 * collapse) * settle;
  for (const { obj, y, from, to } of lm.parts) {
    const up = clamp01((build - from) / (to - from));
    obj.visible = up > 0 && (y === 0 && from < 0.5 ? true : collapse < (from >= 0.8 ? 0.3 : 0.6));
    obj.position.y = y * height;
    obj.scale.y = Math.max(0.001, up * height);
  }
  lm.lean.rotation.z = -LEAN * collapse * DEG;
  // tipped about its middle, so lifted for its low side to stay out of the ground
  lm.lean.position.y = 0.2 * collapse * settle;

  if (lm.scaffold) {
    lm.scaffold.visible = build < 1;
    lm.scaffold.scale.y = Math.min(1, build / 0.5 + 0.15);
  }
  for (const { mesh, r } of lm.rubble) {
    const s = Math.max(0.001, collapse);
    mesh.visible = collapse > 0;
    mesh.scale.set(s, 0.7 * s * settle, s);
    mesh.position.y = (0.15 + 0.6 * r) * s * settle;
  }

  for (const move of lm.movers) move(pose.phase, pose.work, pose.lights);

  // near the threshold a window blinks
  lm.lights.forEach(({ pane, hash }, i) => {
    const { lights } = pose;
    pane.visible = lights > 0 && (hash < lights - 0.1 || (hash < lights + 0.1 && hash01(i, Math.floor(pose.phase * 8), 3) < 0.5));
  });

  for (const puffs of lm.smoke) {
    puffs.forEach((puff, j) => {
      const u = (((pose.phase + j / PUFFS) % 1) + 1) % 1;
      puff.visible = pose.smoke > 0;
      puff.position.set(-0.35 * u, 0.85 * u, 0);
      puff.scale.setScalar(Math.max(0.001, (0.1 + 0.15 * u) * Math.min(1.3, pose.smoke) * Math.min(1, u / 0.15, (1 - u) / 0.25)));
    });
  }
  for (const flag of lm.flags) flag.rotation.y = (65 + pose.flag) * DEG;
}

/** Weathers as a building does: the walls go grey, the rest dark and rotten, and the rubble settles. */
export function landmarkDecay(p: LandmarkParams): DecayRecipe {
  return { flesh: [p.walls], rotted: 'fur', bare: 'fur', thin: 1, keep: ['dark', 'fur'], soft: { rot: 'hair', bare: 'hair' } };
}

export function disposeLandmark(lm: Landmark): void {
  disposeTree(lm.root);
}
