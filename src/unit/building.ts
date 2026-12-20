import { ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, LatheGeometry, Mesh, Object3D, OctahedronGeometry, Shape, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import type { BuildingPose } from '../anim/types';
import type { DecayRecipe } from '../render/decay';
import type { MaterialLibrary } from '../render/materials';
import type { RampName } from '../render/palette';
import { buildingLayout, covered, hash01, NORMALS, SIDES, type Block, type BuildingParams, type Layout, type Opening } from './building-params';
import { disposeTree, PartBuilder } from './parts';

const DEG = Math.PI / 180;

/** Share of the windows on each side of the `lights` threshold that blink. */
const FLICKER_BAND = 0.1;
const PUFFS = 4;
/** How far a block leans once it has fallen, in degrees. */
const LEAN = 14;

interface BlockRig {
  block: Block;
  /** On the ground under the block's middle: what stays put, the foundation, scaffold and rubble. */
  base: Group;
  /** Pivots on the foot of one wall, so the block leans over as it falls without sinking into the ground. */
  lean: Group;
  /** Which way it leans: rotation about X or Z, and the sign that keeps it above the ground. */
  tilt: { axis: 'x' | 'z'; sign: number };
  /** When it starts to fall, 0-0.3 of the way through the collapse. */
  delay: number;
  /** Scaled in height as it rises and crumbles. */
  walls: Group;
  /** Sits on top of the walls. */
  roof: Group;
  /** Windows and doors with the height of their top, shown once the walls reach it. */
  openings: { obj: Object3D; top: number }[];
  scaffold: Group;
  foundation: Mesh;
  rubble: { mesh: Mesh; r: number }[];
}

export interface Building {
  /** Building origin: on the ground under the middle of its footprint, front facing +Z. */
  root: Group;
  /** Child of root that jolts when the building is hit. */
  body: Group;
  blocks: BlockRig[];
  /** Each window's glowing pane, and a fixed number that decides when it's lit. */
  lights: { pane: Mesh; hash: number }[];
  /** The front door's leaf, on its hinge, and the light inside, seen when it's open. */
  door: { hinge: Group; inside: Mesh };
  /** The puffs over each chimney. */
  smoke: Mesh[][];
  flag: Group | null;
  /** Headstones around it, which come up first as it's built; null without graves. */
  graves: Group | null;
  /** What stands on the ground around it (graves, palisade, pylons), which comes up first. */
  yard: Group[];
  /** Crystals that float, bob and turn, at the height they float at. */
  floaters: { obj: Object3D; y: number }[];
  layout: Layout;
  size: number;
}

export function buildBuilding(p: BuildingParams, mats: MaterialLibrary): Building {
  const b = new PartBuilder(mats);
  const layout = buildingLayout(p);
  const S = p.size;

  const root = new Group();
  root.name = 'building';
  const body = new Group();
  body.name = 'body';
  root.add(body);

  const lights: Building['lights'] = [];
  const smoke: Mesh[][] = [];
  const floaters: Building['floaters'] = [];
  let flag: Group | null = null;
  let door: Building['door'] | null = null;

  const blocks = layout.blocks.map((block, i): BlockRig => {
    const { w, d, height: H } = block;
    const base = new Group();
    base.name = `block${i}`;
    base.position.set(block.x, 0, block.z);
    body.add(base);

    // the wall it falls toward
    const fallSide = Math.floor(hash01(p.seed, i, 99) * 4);
    const tilt = fallSide % 2 === 0 ? { axis: 'x' as const, sign: fallSide === 0 ? 1 : -1 } : { axis: 'z' as const, sign: fallSide === 1 ? 1 : -1 };
    const pivot: [number, number] = tilt.axis === 'x' ? [0, (tilt.sign * d) / 2] : [(tilt.sign * w) / 2, 0];
    const lean = new Group();
    lean.name = 'lean';
    lean.position.set(pivot[0], 0, pivot[1]);
    base.add(lean);
    const content = new Group();
    content.position.set(-pivot[0], 0, -pivot[1]);
    lean.add(content);

    const walls = new Group();
    walls.name = 'walls';
    content.add(walls);
    b.box(walls, p.walls, [w, H, d], [0, H / 2, 0]);
    b.box(walls, p.trim, [w + 0.08 * S, 0.18 * S, d + 0.08 * S], [0, 0.09 * S, 0]);
    // a beam around each floor and the top of the walls, and posts at the corners
    for (let f = 1; f <= block.floors; f++) b.box(walls, p.trim, [w + 0.04 * S, 0.08 * S, d + 0.04 * S], [0, Math.min(f * layout.floorH, H - 0.04 * S), 0]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(walls, p.trim, [0.1 * S, H, 0.1 * S], [(sx * w) / 2, H / 2, (sz * d) / 2]);

    const roof = new Group();
    roof.name = 'roof';
    roof.position.y = H;
    content.add(roof);
    const bannerHere = p.banner && i === layout.bannerOn;
    const surface = buildRoof(b, roof, block, p, i, bannerHere, floaters);
    if (p.snow) buildSnow(b, roof, block, p);
    if (p.dragons) buildDragons(b, roof, block, p);
    if (block.chimney) smoke.push(buildChimney(b, roof, block.chimney, surface, p));
    if (p.spikes) buildCornerSpikes(b, walls, block, p);
    // trimmings on the walls, shown and knocked off like the windows
    const trimmings: BlockRig['openings'] = [
      ...(p.bones ? buildSkulls(b, walls, layout, i, p) : []),
      ...(p.vines ? buildVines(b, walls, layout, i, p) : []),
      ...(p.awnings ? buildAwnings(b, walls, layout, i, p) : []),
      ...(p.lava ? buildWallCracks(b, walls, layout, i, p) : []),
    ];
    if (p.banner && i === layout.bannerOn) flag = buildBanner(b, roof, block, p);

    const openings: BlockRig['openings'] = [...trimmings];
    for (const win of block.windows) {
      const g = onWall(content, block, win, 'window');
      const [ww, wh] = layout.window;
      g.position.y += wh / 2;
      b.box(g, p.trim, [ww + 0.08 * S, wh + 0.08 * S, 0.06 * S]);
      b.box(g, 'dark', [ww, wh, 0.05 * S], [0, 0, 0.015 * S]);
      const pane = b.box(g, p.light, [ww * 0.9, wh * 0.9, 0.02 * S], [0, 0, 0.04 * S]);
      pane.name = 'glow';
      lights.push({ pane, hash: hash01(p.seed, 7, lights.length) });
      openings.push({ obj: g, top: win.y + wh });
    }
    if (i === 0) {
      const g = onWall(content, block, layout.door, 'door');
      const [dw, dh] = layout.doorSize;
      b.box(g, p.trim, [dw + 0.12 * S, dh + 0.08 * S, 0.06 * S], [0, (dh + 0.08 * S) / 2, 0]);
      const inside = b.box(g, p.light, [dw, dh, 0.02 * S], [0, dh / 2, 0.035 * S]);
      inside.name = 'inside';
      const hinge = new Group();
      hinge.name = 'hinge';
      hinge.position.set(-dw / 2, 0, 0.05 * S);
      g.add(hinge);
      const leaf: RampName = p.walls === 'hair' || p.trim === 'hair' ? 'wood' : 'hair';
      b.box(hinge, leaf, [dw, dh, 0.05 * S], [dw / 2, dh / 2, 0]);
      if (p.style === 'dwarf') {
        // iron bands and a ring, under a stone lintel
        for (const f of [0.22, 0.75]) b.box(hinge, 'blackSteel', [dw, 0.08 * S, 0.03 * S], [dw / 2, f * dh, 0.035 * S]);
        b.mesh(hinge, new TorusGeometry(0.07 * S, 0.018 * S, 4, 8), 'gold', [dw * 0.75, dh * 0.48, 0.05 * S]);
        b.box(g, p.walls, [dw + 0.36 * S, 0.14 * S, 0.14 * S], [0, dh + 0.07 * S, 0.03 * S]);
        for (const s of [-1, 1]) b.box(g, p.walls, [0.14 * S, dh, 0.12 * S], [s * (dw / 2 + 0.11 * S), dh / 2, 0.02 * S]);
      }
      door = { hinge, inside };
      openings.push({ obj: g, top: dh });
      const [, doorH] = layout.doorSize;
      if (p.portico) openings.push({ obj: buildPortico(b, onWall(walls, block, layout.door, 'portico'), layout, p), top: doorH + 0.32 * S });
      if (p.bones) openings.push({ obj: buildTusks(b, onWall(walls, block, layout.door, 'tusks'), layout, p), top: doorH + 0.35 * S });
    }

    // the undead, elves, crystal and demons rise between pillars of light; town and orcs build in scaffolding
    const magic = p.style === 'undead' || p.style === 'elf' || p.style === 'crystal' || p.style === 'demon';
    const ground: RampName = p.style === 'elf' ? 'green' : magic ? 'dark' : 'hair';
    const foundation = b.box(base, ground, [w + 0.3 * S, 0.05 * S, d + 0.3 * S], [0, 0.025 * S, 0]);
    foundation.name = 'foundation';
    const scaffold = magic ? buildSoulPillars(b, base, block, p) : buildScaffold(b, base, block, layout.floorH, S);
    const rubble = Array.from({ length: 6 }, (_, k) => {
      const r = (0.3 + 0.25 * hash01(p.seed, i, k, 1)) * Math.min(w, d) * 0.5;
      const ramp = [p.walls, p.trim, p.roofColor][k % 3];
      const pos: [number, number, number] = [(hash01(p.seed, i, k, 2) - 0.5) * 0.7 * w, 0, (hash01(p.seed, i, k, 3) - 0.5) * 0.7 * d];
      const mesh = b.mesh(base, new IcosahedronGeometry(r, 0), ramp, pos, [0, 360 * hash01(p.seed, i, k, 4), 0]);
      mesh.name = 'rubble';
      return { mesh, r };
    });

    return { block, base, lean, tilt, delay: 0.3 * hash01(p.seed, i, 98), walls, roof, openings, scaffold, foundation, rubble };
  });

  const graves = layout.graves.length ? buildGraves(b, body, layout, p) : null;
  const yard = [
    graves,
    layout.palisade.length ? buildPalisade(b, body, layout, p) : null,
    layout.pylons.length ? buildPylons(b, body, layout, p, floaters) : null,
    layout.rocks.length ? buildRocks(b, body, layout, p) : null,
    p.lava ? buildLava(b, body, p) : null,
    p.chunks ? buildChunks(b, body, p, floaters) : null,
  ].filter((g): g is Group => g !== null);
  return { root, body, blocks, lights, door: door!, smoke, flag, graves, yard, floaters, layout, size: S };
}

/** A group on the outside of a block's wall, at the opening's foot, its +Z facing out. */
function onWall(parent: Object3D, block: Block, o: Opening, name: string): Group {
  const [nx, nz] = NORMALS[o.side];
  const g = new Group();
  g.name = name;
  g.position.set(nx * (block.w / 2) + (nx === 0 ? o.along : 0), o.y, nz * (block.d / 2) + (nz === 0 ? o.along : 0));
  g.rotation.y = Math.atan2(nx, nz);
  parent.add(g);
  return g;
}

/**
 * The block's roof, its eaves at the roof group's origin. Returns the height of its top surface
 * at a point (x, z) of the block, for what stands on it.
 */
function buildRoof(
  b: PartBuilder,
  roof: Group,
  block: Block,
  p: BuildingParams,
  index: number,
  bannerHere: boolean,
  floaters: Building['floaters'],
): (x: number, z: number) => number {
  const S = p.size;
  const { w, d, rise } = block;
  const o = 0.12 * S;
  // a spike on the peak, where there's no flag
  const peak = (y: number) => p.spikes && !bannerHere && spike(b, roof, p.trim, 0.06 * S, 0.45 * S, [0, y, 0]);

  if (block.roof === 'broken') return buildBrokenRoof(b, roof, block, p, index);

  if (block.roof === 'hide') {
    // six sides of skin over the walls, the poles crossing out of the top
    const geo = new ConeGeometry(Math.SQRT1_2, 1, 6, 1).translate(0, 0.5, 0);
    const [ow, od] = [w + o, d + o];
    b.mesh(roof, geo, p.roofColor).scale.set(ow, rise, od);
    if (p.teamRoof) pyramidBand(b, roof, ow, od, rise, 0.25, 6);
    const poleH = 0.45 * S;
    for (const a of [0, 120, 240]) {
      b.cylinder(roof, 'wood', 0.025 * S, poleH, [0.06 * S * Math.sin(a * DEG), rise - 0.12 * S + poleH / 2, 0.06 * S * Math.cos(a * DEG)], [Math.cos(a * DEG) * 18, 0, -Math.sin(a * DEG) * 18], 5);
    }
    // the flats of the hexagon are a little in from its corners
    const flat = Math.SQRT1_2 * Math.cos(Math.PI / 6);
    return (x, z) => rise * Math.max(0, 1 - Math.max(Math.abs(x) / (ow * flat), Math.abs(z) / (od * flat)));
  }

  if (block.roof === 'slab') {
    // three courses of stone, each drawn in a little, a team band round the lowest
    const h = rise / 3;
    for (let k = 0; k < 3; k++) {
      const grow = (0.14 - 0.18 * k) * S;
      b.box(roof, k === 1 ? p.trim : p.roofColor, [w + grow, h, d + grow], [0, h * (k + 0.5), 0]);
    }
    if (p.teamRoof) b.box(roof, 'team', [w + 0.17 * S, 0.09 * S, d + 0.17 * S], [0, h * 0.5, 0]);
    return () => rise;
  }

  if (block.roof === 'onion') {
    // a drum, then the bulb drawn up to a point, as wide as the narrow side allows
    const r = 0.5 * Math.min(w, d);
    const drum = 0.14 * rise;
    b.box(roof, p.walls, [w + 0.08 * S, 0.1 * S, d + 0.08 * S], [0, 0.05 * S, 0]);
    b.cylinder(roof, p.walls, 0.72 * r, drum, [0, drum / 2 + 0.05 * S, 0], [0, 0, 0], 10);
    const profile = ([[0.72, 0], [1, 0.22], [0.95, 0.42], [0.6, 0.62], [0.22, 0.78], [0, 1]] as const).map(([x, y]) => new Vector2(x * r, y * (rise - drum)));
    b.mesh(roof, new LatheGeometry(profile, 10), p.roofColor, [0, drum, 0]);
    if (p.teamRoof) b.cylinder(roof, 'team', 1.03 * r, 0.1 * S, [0, drum + 0.24 * (rise - drum), 0], [0, 0, 0], 10);
    if (!peak(rise - 0.05 * S) && !bannerHere) b.cylinder(roof, 'gold', 0.025 * S, 0.22 * S, [0, rise + 0.08 * S, 0], [0, 0, 0], 6);
    return (x, z) => (Math.hypot(x, z) < r ? rise * 0.6 : 0.1 * S);
  }

  if (block.roof === 'leaf') {
    // a crown of foliage: a big clump in the middle, smaller ones around it, out over the eaves
    const [hw, hd] = [w / 2, d / 2];
    const clump = (x: number, y: number, z: number, r: number, k: number) => {
      const m = b.mesh(roof, new IcosahedronGeometry(1, 0), k % 3 === 2 ? 'scales' : p.roofColor, [x, y, z], [0, 360 * hash01(p.seed, index, k, 71), 0]);
      m.scale.set(r, r * 0.75, r);
    };
    const R = Math.min(hw, hd);
    clump(0, rise - 0.6 * R * 0.75, 0, 0.6 * R + 0.15 * S, 0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 2 * Math.PI + hash01(p.seed, index, 72);
      clump(0.75 * hw * Math.sin(a), 0.4 * R * 0.75 + 0.05 * S, 0.75 * hd * Math.cos(a), 0.4 * R + 0.1 * S, k + 1);
    }
    // a sash of team colour round the eaves, under the leaves
    b.box(roof, p.teamRoof ? 'team' : p.trim, [w + 0.06 * S, 0.12 * S, d + 0.06 * S], [0, 0.06 * S, 0]);
    return () => rise;
  }

  if (block.roof === 'crystal') {
    // a flat cap, rimmed, and the crystal floating over it
    const capH = 0.16 * S;
    b.box(roof, p.roofColor, [w + 0.08 * S, capH, d + 0.08 * S], [0, capH / 2, 0]);
    b.box(roof, p.teamRoof ? 'team' : p.trim, [w + 0.14 * S, 0.06 * S, d + 0.14 * S], [0, capH - 0.03 * S, 0]);
    b.box(roof, p.trim, [0.4 * S, 0.1 * S, 0.4 * S], [0, capH + 0.05 * S, 0]);
    const gap = 0.12 * S;
    const h = rise - capH - gap - 0.1 * S;
    const r = Math.min(0.3 * Math.min(w, d), 0.4 * h);
    const crystal = new Group();
    crystal.name = 'crystal';
    const y = capH + 0.1 * S + gap + h / 2;
    crystal.position.y = y;
    roof.add(crystal);
    b.mesh(crystal, new OctahedronGeometry(1, 0), p.light).scale.set(r, h / 2, r);
    floaters.push({ obj: crystal, y });
    return () => capH;
  }

  if (block.roof === 'spire') {
    const geo = new ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    const [ow, od] = [w + o, d + o];
    b.mesh(roof, geo, p.roofColor).scale.set(ow, rise, od);
    if (p.teamRoof) pyramidBand(b, roof, ow, od, rise, 0.2);
    // ribs down the corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const [cx, cz] = [(sx * ow) / 2, (sz * od) / 2];
        const dist = Math.hypot(cx, cz);
        const rib = new Group();
        rib.position.set(cx / 2, rise / 2, cz / 2);
        rib.rotation.set(-Math.atan2(dist, rise), Math.atan2(cx, cz), 0, 'YXZ');
        roof.add(rib);
        b.box(rib, p.trim, [0.06 * S, Math.hypot(rise, dist), 0.06 * S]);
      }
    }
    if (!peak(rise - 0.05 * S) && !bannerHere) b.mesh(roof, new IcosahedronGeometry(0.1 * S, 0), p.light, [0, rise + 0.08 * S, 0]);
    return (x, z) => rise * Math.max(0, 1 - Math.max(Math.abs(x) / (ow / 2), Math.abs(z) / (od / 2)));
  }

  if (block.roof === 'dome') {
    const [rw, rd] = [w / 2 + 0.04 * S, d / 2 + 0.04 * S];
    b.mesh(roof, new SphereGeometry(1, 14, 6, 0, 2 * Math.PI, 0, Math.PI / 2), p.roofColor).scale.set(rw, rise, rd);
    b.box(roof, p.trim, [w + 0.1 * S, 0.1 * S, d + 0.1 * S], [0, 0.05 * S, 0]);
    if (p.teamRoof) {
      const band = new SphereGeometry(1, 14, 2, 0, 2 * Math.PI, Math.PI / 2 - 0.45, 0.45);
      b.mesh(roof, band, 'team').scale.set(rw * 1.03, rise * 1.03, rd * 1.03);
    }
    if (!peak(rise - 0.05 * S) && !bannerHere) b.cylinder(roof, p.trim, 0.03 * S, 0.25 * S, [0, rise + 0.1 * S, 0], [0, 0, 0], 6);
    return (x, z) => rise * Math.sqrt(Math.max(0, 1 - (x / rw) ** 2 - (z / rd) ** 2));
  }

  if (block.roof === 'stepped') {
    const tiers = steppedTiers(block, S);
    const th = rise / tiers.length;
    tiers.forEach(([tw, td], k) => {
      b.box(roof, p.roofColor, [tw, th, td], [0, th * (k + 0.5), 0]);
      b.box(roof, p.teamRoof ? 'team' : p.trim, [tw + 0.04 * S, 0.07 * S, td + 0.04 * S], [0, th * (k + 1) - 0.035 * S, 0]);
    });
    // an altar on top, its fire burning
    b.box(roof, 'dark', [0.3 * S, 0.18 * S, 0.3 * S], [0, rise + 0.09 * S, 0]);
    b.mesh(roof, new IcosahedronGeometry(0.1 * S, 0), p.light, [0, rise + 0.28 * S, 0]);
    return (x, z) => {
      let top = 0;
      tiers.forEach(([tw, td], k) => Math.abs(x) <= tw / 2 && Math.abs(z) <= td / 2 && (top = th * (k + 1)));
      return top;
    };
  }

  if (block.roof === 'gable' || block.roof === 'steep') {
    // built with the ridge along Z, then turned to run along the long side
    const alongX = w >= d;
    const [span, len] = alongX ? [d, w] : [w, d];
    const frame = new Group();
    frame.rotation.y = alongX ? 90 * DEG : 0;
    roof.add(frame);
    const half = span / 2 + o;
    const slope = Math.atan2(rise, half) / DEG;
    for (const side of [-1, 1]) {
      b.box(frame, p.roofColor, [Math.hypot(half, rise), 0.07 * S, len + 2 * o], [(side * half) / 2, rise / 2, 0], [0, 0, -side * slope]);
      if (p.teamRoof) eaveBand(b, frame, side, half, rise, len + 2 * o, S);
    }
    b.box(frame, p.trim, [0.1 * S, 0.1 * S, len + 2 * o + 0.04 * S], [0, rise + 0.03 * S, 0]);
    if (p.spikes) for (const f of [-0.3, 0, 0.3]) spike(b, frame, p.trim, 0.05 * S, 0.3 * S, [0, rise + 0.06 * S, f * len]);
    // the gable ends, in the walls' colour, under the slopes
    const tri = new Shape();
    tri.moveTo(-span / 2, 0);
    tri.lineTo(span / 2, 0);
    tri.lineTo(0, rise * 0.97);
    tri.closePath();
    const geo = new ExtrudeGeometry(tri, { depth: len, bevelEnabled: false });
    geo.translate(0, 0, -len / 2);
    b.mesh(frame, geo, p.walls);
    return (x, z) => rise * Math.max(0, 1 - Math.abs(alongX ? z : x) / half) + 0.035 * S;
  }

  if (block.roof === 'hip') {
    // a square pyramid with a base 1 across, stretched over the walls
    const geo = new ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    const [ow, od] = [w + 2 * o, d + 2 * o];
    b.mesh(roof, geo, p.roofColor).scale.set(ow, rise, od);
    if (p.teamRoof) pyramidBand(b, roof, ow, od, rise, block.tower ? 0.2 : 0.3);
    if (!peak(rise - 0.05 * S) && block.tower) b.cylinder(roof, p.trim, 0.03 * S, 0.25 * S, [0, rise + 0.1 * S, 0], [0, 0, 0], 6);
    return (x, z) => rise * Math.max(0, 1 - Math.max(Math.abs(x) / (ow / 2), Math.abs(z) / (od / 2)));
  }

  // flat: a low slab behind a parapet, crenellated
  const t = 0.1 * S;
  b.box(roof, p.style === 'desert' ? p.walls : 'dark', [w - t, 0.06 * S, d - t], [0, 0.03 * S, 0]);
  for (const s of [-1, 1]) {
    b.box(roof, p.walls, [w, rise, t], [0, rise / 2, (s * (d - t)) / 2]);
    b.box(roof, p.walls, [t, rise, d - 2 * t], [(s * (w - t)) / 2, rise / 2, 0]);
  }
  const merlon = 0.2 * S;
  for (const [len, alongX] of [[w, true], [d, false]] as const) {
    const n = Math.max(2, Math.floor(len / (2 * merlon)));
    for (let k = 0; k < n; k++) {
      const a = (k - (n - 1) / 2) * (len / n);
      for (const s of [-1, 1]) {
        const off = (s * ((alongX ? d : w) - t)) / 2;
        b.box(roof, p.teamRoof ? 'team' : p.walls, [alongX ? merlon : t, 0.16 * S, alongX ? t : merlon], alongX ? [a, rise + 0.08 * S, off] : [off, rise + 0.08 * S, a]);
      }
    }
  }
  return () => rise;
}

/**
 * A band of team colour around the foot of a pyramid roof `ow` by `od` and `rise` high, up to
 * `f` of the way to the peak, just proud of the slopes.
 */
function pyramidBand(b: PartBuilder, roof: Group, ow: number, od: number, rise: number, f: number, sides = 4): void {
  const geo = new CylinderGeometry(Math.SQRT1_2 * (1 - f), Math.SQRT1_2, f, sides, 1, true).translate(0, f / 2, 0);
  if (sides === 4) geo.rotateY(Math.PI / 4);
  b.mesh(roof, geo, 'team').scale.set(ow * 1.03, rise * 1.03, od * 1.03);
}

/** A strip of team colour along the eave of a gable slope, on the `side` half of `frame`. */
function eaveBand(b: PartBuilder, frame: Group, side: number, half: number, rise: number, len: number, S: number): void {
  const hyp = Math.hypot(half, rise);
  const bw = Math.min(0.24 * S, 0.4 * hyp);
  // from the middle of the slope toward its eave
  const k = (hyp - bw) / 2 / hyp;
  const slope = Math.atan2(rise, half) / DEG;
  b.box(frame, 'team', [bw, 0.09 * S, len], [side * (half / 2 + half * k), rise / 2 - rise * k, 0], [0, 0, -side * slope]);
}

/** The tiers of a stepped roof, bottom first: their width and depth. */
function steppedTiers(block: Block, S: number): [number, number][] {
  const inset = 0.14 * Math.min(block.w, block.d);
  return [0, 1, 2].map((k) => [block.w + 0.1 * S - 2 * k * inset, block.d + 0.1 * S - 2 * k * inset]);
}

/**
 * A gable fallen in: the slopes in strips along the ridge, some of them gone, bare rafters left
 * where they were and the dark of the loft showing through.
 */
function buildBrokenRoof(b: PartBuilder, roof: Group, block: Block, p: BuildingParams, index: number): (x: number, z: number) => number {
  const S = p.size;
  const { w, d, rise } = block;
  const o = 0.12 * S;
  const alongX = w >= d;
  const [span, len] = alongX ? [d, w] : [w, d];
  const frame = new Group();
  frame.rotation.y = alongX ? 90 * DEG : 0;
  roof.add(frame);
  const half = span / 2 + o;
  const slope = Math.atan2(rise, half) / DEG;
  const hyp = Math.hypot(half, rise);
  const full = len + 2 * o;
  const strips = Math.max(3, Math.round(full / (0.45 * S)));
  const stripLen = full / strips;
  for (const side of [-1, 1]) {
    for (let k = 0; k < strips; k++) {
      const z = -full / 2 + stripLen * (k + 0.5);
      // at least one hole, on the side that faces the camera
      const gone = hash01(p.seed, index, side + 1, k, 41) < 0.35 || (side === 1 && k === Math.floor(strips / 2));
      if (gone) b.box(frame, p.trim, [hyp, 0.06 * S, 0.06 * S], [(side * half) / 2, rise / 2, z], [0, 0, -side * slope]);
      else {
        b.box(frame, p.roofColor, [hyp, 0.07 * S, stripLen * 0.98], [(side * half) / 2, rise / 2, z], [0, 0, -side * slope]);
        if (p.teamRoof) {
          const band = new Group();
          band.position.z = z;
          frame.add(band);
          eaveBand(b, band, side, half, rise, stripLen * 0.98, S);
        }
      }
    }
  }
  // the ridge, snapped
  const cut = 0.25 * full;
  b.box(frame, p.trim, [0.1 * S, 0.1 * S, full - cut], [0, rise + 0.03 * S, -cut / 2]);
  if (p.spikes) spike(b, frame, p.trim, 0.05 * S, 0.3 * S, [0, rise + 0.06 * S, -0.3 * len]);
  // gable ends in the walls' colour, the dark loft between them
  const tri = (sx: number, sy: number) => {
    const t = new Shape();
    t.moveTo((-span / 2) * sx, 0);
    t.lineTo((span / 2) * sx, 0);
    t.lineTo(0, rise * 0.97 * sy);
    t.closePath();
    return t;
  };
  for (const end of [-1, 1]) {
    const geo = new ExtrudeGeometry(tri(1, 1), { depth: 0.06 * S, bevelEnabled: false });
    geo.translate(0, 0, end * (len / 2) - (end > 0 ? 0.06 * S : 0));
    b.mesh(frame, geo, p.walls);
  }
  const loft = new ExtrudeGeometry(tri(0.92, 0.88), { depth: len - 0.12 * S, bevelEnabled: false });
  loft.translate(0, 0, -(len - 0.12 * S) / 2);
  b.mesh(frame, loft, 'dark');
  return (x, z) => rise * Math.max(0, 1 - Math.abs(alongX ? z : x) / half) + 0.035 * S;
}

/** A cone pointing up from `at`, or along `rot` (degrees). */
function spike(b: PartBuilder, parent: Object3D, ramp: RampName, r: number, h: number, at: [number, number, number], rot: [number, number, number] = [0, 0, 0]): Mesh {
  const geo = new ConeGeometry(r, h, 5).translate(0, h / 2, 0);
  const m = b.mesh(parent, geo, ramp, at, rot);
  m.name = 'spike';
  return m;
}

/** Spikes on the top corners of the walls, leaning out. */
function buildCornerSpikes(b: PartBuilder, walls: Group, block: Block, p: BuildingParams): void {
  const S = p.size;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) spike(b, walls, p.trim, 0.06 * S, 0.38 * S, [(sx * block.w) / 2, block.height - 0.05 * S, (sz * block.d) / 2], [sz * 30, 0, -sx * 30]);
  }
}

/** A band of skulls along the foot of every wall the camera could see, clear of the door. */
function buildSkulls(b: PartBuilder, walls: Group, layout: Layout, i: number, p: BuildingParams): BlockRig['openings'] {
  const S = p.size;
  const out: BlockRig['openings'] = [];
  const block = layout.blocks[i];
  const y = 0.28 * S;
  for (const side of SIDES) {
    const len = NORMALS[side][0] !== 0 ? block.d : block.w;
    const n = Math.max(1, Math.floor((len - 0.2 * S) / (0.38 * S)));
    for (let k = 0; k < n; k++) {
      const along = (k - (n - 1) / 2) * (len / n);
      if (i === 0 && side === layout.door.side && Math.abs(along - layout.door.along) < 0.75 * S) continue;
      if (covered(layout.blocks, i, side, along, y)) continue;
      const g = onWall(walls, block, { side, along, y }, 'skull');
      b.mesh(g, new IcosahedronGeometry(0.075 * S, 0), 'bone', [0, 0, 0.05 * S]);
      b.box(g, 'dark', [0.09 * S, 0.03 * S, 0.02 * S], [0, 0.005 * S, 0.12 * S]);
      out.push({ obj: g, top: y + 0.08 * S });
    }
  }
  return out;
}

/** Two curved bones, either side of the door, arching toward each other over it. */
function buildTusks(b: PartBuilder, g: Group, layout: Layout, p: BuildingParams): Group {
  const S = p.size;
  const [dw, dh] = layout.doorSize;
  const foot = dw / 2 + 0.38 * S;
  const R = foot - 0.1 * S;
  for (const s of [-1, 1]) {
    const arc = new Group();
    arc.position.set(s * (foot - R), 0, 0.22 * S);
    arc.scale.y = (dh + 0.3 * S) / R;
    arc.rotation.z = s < 0 ? Math.PI / 2 : 0;
    g.add(arc);
    b.mesh(arc, new TorusGeometry(R, 0.05 * S, 4, 8, Math.PI / 2), 'bone');
  }
  return g;
}

/** Columns either side of the door, a lintel over them and a step before it. */
function buildPortico(b: PartBuilder, g: Group, layout: Layout, p: BuildingParams): Group {
  const S = p.size;
  const [dw, dh] = layout.doorSize;
  const h = dh + 0.2 * S;
  for (const s of [-1, 1]) {
    b.cylinder(g, p.trim, 0.07 * S, h, [s * (dw / 2 + 0.16 * S), h / 2, 0.2 * S], [0, 0, 0], 8);
    b.box(g, p.trim, [0.2 * S, 0.08 * S, 0.2 * S], [s * (dw / 2 + 0.16 * S), 0.04 * S, 0.2 * S]);
  }
  b.box(g, p.trim, [dw + 0.55 * S, 0.12 * S, 0.34 * S], [0, h + 0.06 * S, 0.15 * S]);
  b.box(g, p.walls, [dw + 0.5 * S, 0.06 * S, 0.42 * S], [0, 0.03 * S, 0.2 * S]);
  return g;
}

/** Vines up the walls from the ground, near the corners, leaves at their tips. */
function buildVines(b: PartBuilder, walls: Group, layout: Layout, i: number, p: BuildingParams): BlockRig['openings'] {
  const S = p.size;
  const block = layout.blocks[i];
  const out: BlockRig['openings'] = [];
  for (const side of SIDES) {
    const len = NORMALS[side][0] !== 0 ? block.d : block.w;
    for (const [k, along] of [-1, 1].map((s) => s * (len / 2 - 0.16 * S)).entries()) {
      if (hash01(p.seed, i, SIDES.indexOf(side), k, 81) >= 0.65) continue;
      const h = (0.45 + 0.45 * hash01(p.seed, i, SIDES.indexOf(side), k, 82)) * block.height;
      if (covered(layout.blocks, i, side, along, h)) continue;
      const g = onWall(walls, block, { side, along, y: 0 }, 'vine');
      b.box(g, 'scales', [0.07 * S, h, 0.04 * S], [0, h / 2, 0.03 * S]);
      // leaves along it, and a clump at the top
      for (let j = 1; j * 0.35 * S < h; j++) b.mesh(g, new IcosahedronGeometry(0.07 * S, 0), 'green', [(j % 2 ? 1 : -1) * 0.06 * S, j * 0.35 * S, 0.05 * S]);
      b.mesh(g, new IcosahedronGeometry(0.11 * S, 0), 'green', [0, h, 0.06 * S]);
      out.push({ obj: g, top: h + 0.1 * S });
    }
  }
  return out;
}

/** Snow on the upper part of gable slopes, the tips of pyramids and flat tops. */
function buildSnow(b: PartBuilder, roof: Group, block: Block, p: BuildingParams): void {
  const S = p.size;
  const { w, d, rise } = block;
  if (block.roof === 'gable' || block.roof === 'steep') {
    const alongX = w >= d;
    const [span, len] = alongX ? [d, w] : [w, d];
    const frame = new Group();
    frame.rotation.y = alongX ? 90 * DEG : 0;
    roof.add(frame);
    const half = span / 2 + 0.12 * S;
    const slope = Math.atan2(rise, half) / DEG;
    // from the ridge a little over half way down
    const f = 0.42;
    for (const side of [-1, 1]) {
      b.box(frame, 'silver', [Math.hypot(half, rise) * f, 0.1 * S, len + 0.26 * S], [(side * half * f) / 2, rise * (1 - f / 2) + 0.02 * S, 0], [0, 0, -side * slope]);
    }
  } else if (block.roof === 'hip' || block.roof === 'spire') {
    const o = block.roof === 'hip' ? 0.24 * S : 0.12 * S;
    const f = 0.4;
    const geo = new ConeGeometry(Math.SQRT1_2 * f, f, 4, 1).rotateY(Math.PI / 4).translate(0, 1 - f / 2, 0);
    b.mesh(roof, geo, 'silver').scale.set((w + o) * 1.08, rise, (d + o) * 1.08);
  } else if (block.roof === 'flat') {
    b.box(roof, 'silver', [w - 0.2 * S, 0.08 * S, d - 0.2 * S], [0, 0.09 * S, 0]);
  }
}

/** A dragon's neck and head rearing out from each end of a gable ridge. */
function buildDragons(b: PartBuilder, roof: Group, block: Block, p: BuildingParams): void {
  if (block.roof !== 'gable' && block.roof !== 'steep') return;
  const S = p.size;
  const { w, d, rise } = block;
  const alongX = w >= d;
  const len = alongX ? w : d;
  for (const end of [-1, 1]) {
    const g = new Group();
    g.name = 'dragon';
    g.position.y = rise;
    g.rotation.y = (alongX ? 90 * DEG : 0) + (end < 0 ? Math.PI : 0);
    roof.add(g);
    const z = len / 2 + 0.12 * S;
    b.box(g, p.trim, [0.09 * S, 0.45 * S, 0.11 * S], [0, 0.15 * S, z + 0.08 * S], [35, 0, 0]);
    b.box(g, p.trim, [0.12 * S, 0.13 * S, 0.26 * S], [0, 0.38 * S, z + 0.27 * S]);
    b.box(g, p.trim, [0.08 * S, 0.04 * S, 0.18 * S], [0, 0.28 * S, z + 0.29 * S], [20, 0, 0]);
    spike(b, g, 'bone', 0.03 * S, 0.18 * S, [0, 0.43 * S, z + 0.2 * S], [-40, 0, 0]);
  }
}

/** Sloping striped cloth over the door and some ground-floor windows. */
function buildAwnings(b: PartBuilder, walls: Group, layout: Layout, i: number, p: BuildingParams): BlockRig['openings'] {
  const S = p.size;
  const block = layout.blocks[i];
  const [ww, wh] = layout.window;
  const [dw, dh] = layout.doorSize;
  const spots: [Opening, number, number][] = block.windows
    .filter((win, k) => win.y < layout.floorH && hash01(p.seed, i, k, 95) < 0.7)
    .map((win) => [win, ww + 0.2 * S, win.y + wh + 0.08 * S]);
  if (i === 0 && !p.portico) spots.push([layout.door, dw + 0.35 * S, dh + 0.14 * S]);
  return spots.map(([o, width, top]) => {
    const g = onWall(walls, block, { side: o.side, along: o.along, y: top }, 'awning');
    const cloth = new Group();
    cloth.rotation.x = 28 * DEG;
    g.add(cloth);
    const stripes = 4;
    for (let k = 0; k < stripes; k++) {
      b.box(cloth, k % 2 ? 'bone' : p.roofColor, [width / stripes, 0.04 * S, 0.34 * S], [(k - (stripes - 1) / 2) * (width / stripes), 0, 0.17 * S]);
    }
    return { obj: g, top };
  });
}

/** Glowing zigzags climbing from the foot of the walls. */
function buildWallCracks(b: PartBuilder, walls: Group, layout: Layout, i: number, p: BuildingParams): BlockRig['openings'] {
  const S = p.size;
  const block = layout.blocks[i];
  const out: BlockRig['openings'] = [];
  for (const side of SIDES) {
    const len = NORMALS[side][0] !== 0 ? block.d : block.w;
    for (const [k, along] of [-0.3 * len, 0.3 * len].entries()) {
      const s = SIDES.indexOf(side);
      if (hash01(p.seed, i, s, k, 96) >= 0.55) continue;
      const h = (0.3 + 0.35 * hash01(p.seed, i, s, k, 97)) * block.height;
      if (covered(layout.blocks, i, side, along, h)) continue;
      if (i === 0 && side === layout.door.side && Math.abs(along - layout.door.along) < 0.75 * S) continue;
      const g = onWall(walls, block, { side, along, y: 0 }, 'crack');
      for (let j = 0; j < 3; j++) b.box(g, p.light, [0.045 * S, h / 3.3, 0.02 * S], [(j % 2 ? 0.05 : -0.05) * S, (h / 3) * (j + 0.5), 0.06 * S], [0, 0, j % 2 ? 20 : -20]);
      out.push({ obj: g, top: h });
    }
  }
  return out;
}

/** Cracks running out across the ground, glowing. */
function buildLava(b: PartBuilder, body: Group, p: BuildingParams): Group {
  const S = p.size;
  const g = new Group();
  g.name = 'lava';
  body.add(g);
  const n = 9;
  for (let k = 0; k < n; k++) {
    let a = ((k + 0.6 * hash01(p.seed, 98, k)) / n) * 2 * Math.PI;
    let [x, z] = [1.3 * S * Math.sin(a), 1.3 * S * Math.cos(a)];
    for (let j = 0; j < 4; j++) {
      a += 1.4 * (hash01(p.seed, 99, k, j) - 0.5);
      const step = 0.38 * S;
      const [nx, nz] = [x + step * Math.sin(a), z + step * Math.cos(a)];
      if (Math.hypot(nx, nz) > 2.7 * S) break;
      b.box(g, p.light, [(0.11 - 0.02 * j) * S, 0.03 * S, step * 1.1], [(x + nx) / 2, 0.015 * S, (z + nz) / 2], [0, a / DEG, 0]);
      [x, z] = [nx, nz];
    }
  }
  return g;
}

/** Boulders heaped against the walls. */
function buildRocks(b: PartBuilder, body: Group, layout: Layout, p: BuildingParams): Group {
  const g = new Group();
  g.name = 'rocks';
  body.add(g);
  layout.rocks.forEach(([x, z, r], k) => {
    b.mesh(g, new IcosahedronGeometry(r, 0), k % 3 === 2 ? 'hair' : 'fur', [x, r * 0.85, z], [0, 360 * hash01(p.seed, 93, k), 0]);
    // a second on top of some, so they read as a crag
    if (hash01(p.seed, 94, k) < 0.4) b.mesh(g, new IcosahedronGeometry(0.65 * r, 0), 'fur', [x, 1.9 * r, z], [0, 360 * hash01(p.seed, 94, k, 1), 0]);
  });
  return g;
}

/** Broken rock hanging in the air around it, lit from under. */
function buildChunks(b: PartBuilder, body: Group, p: BuildingParams, floaters: Building['floaters']): Group {
  const S = p.size;
  const g = new Group();
  g.name = 'chunks';
  body.add(g);
  for (let k = 0; k < 5; k++) {
    const a = ((k + 0.5 * hash01(p.seed, 101, k)) / 5) * 2 * Math.PI;
    const chunk = new Group();
    const y = (1.2 + 1.4 * hash01(p.seed, 102, k)) * S;
    chunk.position.set(2.5 * S * Math.sin(a), y, 2.5 * S * Math.cos(a));
    g.add(chunk);
    const r = (0.16 + 0.14 * hash01(p.seed, 103, k)) * S;
    b.mesh(chunk, new IcosahedronGeometry(r, 0), p.walls, [0, 0, 0], [20, 360 * hash01(p.seed, 104, k), 15]);
    b.mesh(chunk, new ConeGeometry(0.6 * r, r, 5), p.light, [0, -r, 0], [180, 0, 0]);
    floaters.push({ obj: chunk, y });
  }
  return g;
}

/** Sharpened stakes in a ring. */
function buildPalisade(b: PartBuilder, body: Group, layout: Layout, p: BuildingParams): Group {
  const S = p.size;
  const g = new Group();
  g.name = 'palisade';
  body.add(g);
  for (const [x, z, h] of layout.palisade) {
    const post = h - 0.12 * S;
    b.cylinder(g, p.trim === 'rust' ? 'wood' : 'leather', 0.06 * S, post, [x, post / 2, z], [0, 0, 0], 5);
    b.mesh(g, new ConeGeometry(0.06 * S, 0.12 * S, 5).translate(0, 0.06 * S, 0), 'wood', [x, post, z]);
  }
  return g;
}

/** Tapering obelisks, each with a crystal floating over it. */
function buildPylons(b: PartBuilder, body: Group, layout: Layout, p: BuildingParams, floaters: Building['floaters']): Group {
  const S = p.size;
  const g = new Group();
  g.name = 'pylons';
  body.add(g);
  for (const [x, z] of layout.pylons) {
    const h = 0.7 * S;
    b.box(g, p.walls, [0.26 * S, 0.08 * S, 0.26 * S], [x, 0.04 * S, z]);
    b.mesh(g, new CylinderGeometry(0.06 * S, 0.11 * S, h, 4).rotateY(Math.PI / 4), p.trim, [x, h / 2 + 0.08 * S, z]);
    const crystal = new Group();
    const y = h + 0.3 * S;
    crystal.position.set(x, y, z);
    g.add(crystal);
    b.mesh(crystal, new OctahedronGeometry(1, 0), p.light).scale.set(0.09 * S, 0.16 * S, 0.09 * S);
    floaters.push({ obj: crystal, y });
  }
  return g;
}

/** Headstones and crosses. */
function buildGraves(b: PartBuilder, body: Group, layout: Layout, p: BuildingParams): Group {
  const S = p.size;
  const g = new Group();
  g.name = 'graves';
  body.add(g);
  layout.graves.forEach(([x, z, turn], k) => {
    const grave = new Group();
    grave.position.set(x, 0, z);
    grave.rotation.y = turn * DEG;
    g.add(grave);
    const tilt = 12 * (hash01(p.seed, 33, k) - 0.5);
    const stone: RampName = p.walls === 'fur' ? 'bone' : 'fur';
    if (hash01(p.seed, 34, k) < 0.35) {
      b.box(grave, stone, [0.1 * S, 0.58 * S, 0.1 * S], [0, 0.3 * S, 0], [tilt, 0, 0]);
      b.box(grave, stone, [0.36 * S, 0.1 * S, 0.1 * S], [0, 0.42 * S, 0], [tilt, 0, 0]);
    } else {
      b.box(grave, stone, [0.34 * S, 0.5 * S, 0.12 * S], [0, 0.26 * S, 0], [tilt, 0, 0]);
    }
  });
  return g;
}

/** A chimney through the roof at `at`, and the smoke puffs over it, which poses move. */
function buildChimney(b: PartBuilder, roof: Group, at: [number, number], surface: (x: number, z: number) => number, p: BuildingParams): Mesh[] {
  const S = p.size;
  const top = surface(...at) + 0.4 * S;
  b.box(roof, p.trim, [0.26 * S, top, 0.26 * S], [at[0], top / 2, at[1]]);
  b.box(roof, 'dark', [0.32 * S, 0.06 * S, 0.32 * S], [at[0], top, at[1]]);
  const smoke = new Group();
  smoke.name = 'smoke';
  smoke.position.set(at[0], top + 0.05 * S, at[1]);
  roof.add(smoke);
  // the undead's burn ghostly, elves' and crystal's give off motes of their light, orcs' smoke black
  const ramp: RampName = p.style === 'orc' || p.style === 'demon' ? 'dark' : ['town', 'dwarf', 'desert', 'nordic'].includes(p.style) ? 'fur' : p.light;
  return Array.from({ length: PUFFS }, () => b.mesh(smoke, new IcosahedronGeometry(1, 0), ramp));
}

/** A team flag on a pole, at the peak of the block's roof (at the end of a ridge, on a parapet's corner). */
function buildBanner(b: PartBuilder, roof: Group, block: Block, p: BuildingParams): Group {
  const S = p.size;
  const { w, d, rise } = block;
  const end = hash01(p.seed, 5) < 0.5 ? -1 : 1;
  let at: [number, number, number];
  switch (block.roof) {
    case 'hip':
    case 'spire':
    case 'dome':
    case 'hide':
    case 'leaf':
    case 'onion':
      at = [0, rise, 0];
      break;
    case 'crystal':
      // on the cap's corner, clear of the crystal
      at = [end * (w / 2 - 0.1 * S), 0.16 * S, d / 2 - 0.1 * S];
      break;
    case 'gable':
    case 'broken':
    case 'steep':
      at = w >= d ? [end * 0.4 * w, rise, 0] : [0, rise, end * 0.4 * d];
      break;
    case 'stepped':
      // beside the altar
      at = [end * (steppedTiers(block, S)[2][0] / 2 - 0.08 * S), rise, 0];
      break;
    case 'slab':
    case 'flat':
      at = [end * (w / 2 - 0.1 * S), rise, d / 2 - 0.1 * S];
  }
  const poleH = 0.8 * S;
  const pole = new Group();
  pole.name = 'pole';
  pole.position.set(...at);
  roof.add(pole);
  b.cylinder(pole, 'wood', 0.025 * S, poleH, [0, poleH / 2, 0], [0, 0, 0], 6);
  const flag = new Group();
  flag.name = 'flag';
  flag.position.y = poleH - 0.03 * S;
  pole.add(flag);
  b.box(flag, 'team', [0.03, 0.28 * S, 0.42 * S], [0, -0.14 * S, -0.22 * S]);
  return flag;
}

/** Poles at the corners and planks around each floor, standing clear of the walls. */
function buildScaffold(b: PartBuilder, base: Group, block: Block, floorH: number, S: number): Group {
  const g = new Group();
  g.name = 'scaffold';
  base.add(g);
  const gap = 0.18 * S;
  const [hw, hd] = [block.w / 2 + gap, block.d / 2 + gap];
  const h = block.height + 0.3 * S;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cylinder(g, 'wood', 0.035 * S, h, [sx * hw, h / 2, sz * hd], [0, 0, 0], 5);
  for (let f = 1; f <= block.floors; f++) {
    const y = Math.min(f * floorH, block.height) - 0.1 * S;
    for (const s of [-1, 1]) {
      b.box(g, 'wood', [2 * hw, 0.05 * S, 0.14 * S], [0, y, s * hd]);
      b.box(g, 'wood', [0.14 * S, 0.05 * S, 2 * hd], [s * hw, y, 0]);
    }
  }
  return g;
}

/** Thin pillars of soul light at the corners, in place of scaffolding. */
function buildSoulPillars(b: PartBuilder, base: Group, block: Block, p: BuildingParams): Group {
  const S = p.size;
  const g = new Group();
  g.name = 'scaffold';
  base.add(g);
  const gap = 0.2 * S;
  const h = block.height * 0.8;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const at: [number, number] = [sx * (block.w / 2 + gap), sz * (block.d / 2 + gap)];
      b.cylinder(g, p.light, 0.035 * S, h, [at[0], h / 2, at[1]], [0, 0, 0], 5);
      b.mesh(g, new IcosahedronGeometry(0.08 * S, 0), p.light, [at[0], h + 0.08 * S, at[1]]);
    }
  }
  return g;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Whether a window is lit: below the threshold it is, above it isn't, and near it, it blinks. */
function isLit(hash: number, i: number, lights: number, flicker: number): boolean {
  if (lights <= 0) return false;
  if (hash < lights - FLICKER_BAND) return true;
  if (hash >= lights + FLICKER_BAND) return false;
  return hash01(i, Math.floor(flicker * 8), 3) < 0.5;
}

export function applyBuildingPose(bld: Building, pose: BuildingPose): void {
  const S = bld.size;
  const n = bld.blocks.length;
  const build = pose.build ?? 1;
  const collapse = pose.collapse ?? 0;
  // the rubble settles: stumps and heaps sink lower
  const settle = 1 - 0.7 * (pose.ruin ?? 0);
  const [sx, sz] = pose.shake ?? [0, 0];
  bld.body.position.set(sx, 0, sz);

  for (const [i, r] of bld.blocks.entries()) {
    // the main block goes up first, the others staggered after it; walls, then the roof
    const start = n === 1 ? 0 : (i / (n - 1)) * 0.35;
    const k = clamp01((build - start) / 0.65);
    const wallK = clamp01(k / 0.7);
    const roofK = clamp01((k - 0.7) / 0.3);
    const fall = clamp01((collapse - r.delay) / 0.6);

    const wallScale = Math.max(0.001, wallK * (1 - 0.8 * fall) * settle);
    r.walls.visible = wallK > 0;
    r.walls.scale.y = wallScale;
    const top = r.block.height * wallScale;
    // the roof caves in and is gone among the rubble before the walls are down
    r.roof.visible = roofK > 0 && fall < 0.7;
    r.roof.position.y = top;
    r.roof.scale.y = Math.max(0.001, roofK * (1 - 0.6 * fall) * settle);
    for (const o of r.openings) o.obj.visible = wallK > 0 && o.top <= top + 1e-6 && fall < 0.5;

    const lean = LEAN * fall * r.tilt.sign * DEG;
    r.lean.rotation.set(r.tilt.axis === 'x' ? lean : 0, 0, r.tilt.axis === 'z' ? -lean : 0);

    r.foundation.visible = build < 1;
    r.scaffold.visible = build < 1;
    r.scaffold.scale.y = Math.min(1, wallK + 0.15);
    for (const { mesh, r: radius } of r.rubble) {
      mesh.visible = fall > 0;
      const s = Math.max(0.001, fall);
      mesh.scale.set(s, 0.6 * s * settle, s);
      mesh.position.y = 0.6 * radius * s * settle;
    }
  }

  bld.lights.forEach((l, i) => (l.pane.visible = isLit(l.hash, i, pose.lights, pose.flicker)));

  const { phase, amount } = pose.smoke;
  for (const puffs of bld.smoke) {
    puffs.forEach((puff, j) => {
      // rising, growing and drifting downwind; each swells out of the chimney and fades at the top
      const u = (((phase + j / PUFFS) % 1) + 1) % 1;
      puff.visible = amount > 0;
      puff.position.set(-0.35 * S * u, 0.85 * S * u, 0);
      const fade = Math.min(1, u / 0.15, (1 - u) / 0.25);
      puff.scale.setScalar(Math.max(0.001, S * (0.08 + 0.14 * u) * Math.min(1.3, amount) * fade));
    });
  }

  // what stands around it comes up first
  for (const yard of bld.yard) {
    const g = clamp01(build / 0.25);
    yard.visible = g > 0;
    yard.scale.y = Math.max(0.001, g);
  }

  // the crystals bob and turn with the smoke's phase, so they loop with it
  bld.floaters.forEach((f, k) => {
    const u = pose.smoke.phase + k / 5;
    f.obj.position.y = f.y + 0.05 * S * Math.sin(u * 2 * Math.PI);
    f.obj.rotation.y = (u * Math.PI) / 2;
  });

  if (bld.flag) bld.flag.rotation.y = (pose.flag ?? 0) * DEG;
  const open = pose.door ?? 0;
  bld.door.hinge.rotation.y = -100 * open * DEG;
  bld.door.inside.visible = open > 0.05 && pose.lights > 0;
}

/** Weathers: the walls go grey and everything else dark and rotten, while the rubble settles. */
export function buildingDecay(p: BuildingParams): DecayRecipe {
  return { flesh: [p.walls], rotted: 'fur', bare: 'fur', thin: 1, keep: ['dark', 'fur'], soft: { rot: 'hair', bare: 'hair' } };
}

export function disposeBuilding(bld: Building): void {
  disposeTree(bld.root);
}
