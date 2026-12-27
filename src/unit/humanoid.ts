import { CylinderGeometry, Group, IcosahedronGeometry, Mesh, Object3D } from 'three';
import { JOINTS, type JointName, type Pose } from '../anim/types';
import { markBody, type DecayRecipe } from '../render/decay';
import { Detail } from '../render/detail';
import type { MaterialLibrary } from '../render/materials';
import { METAL_RAMPS, type RampName } from '../render/palette';
import { buildArmorExtras, buildGear, buildHorns, buildLegWear } from './gear';
import { bodyDims, handItems, itemKind, type Hand, type OrbItem, type ShieldItem, type UnitParams, type WeaponItem } from './params';
import { buildBow, buildCape, buildCrossbow, buildMusket, buildPistol, buildFace, buildHelmet, buildOrb, buildQuiver, buildShield, buildWeapon, disposeTree, eyeOf, PartBuilder } from './parts';

const DEG = Math.PI / 180;

/** How far a hunchback is bent forward (degrees). */
const STOOP = 32;
/** With four arms, the first pair is flung out this much (degrees) and the second pair this much, so they don't merge. */
const UPPER_SPLAY = 30;
const LOWER_SPLAY = 8;

/** Resting forearm pitch of a shield arm (shoulder + elbow in the stance pose). */
const SHIELD_FOREARM_PITCH = 80;

export interface Humanoid {
  /** Unit origin: on the ground between the feet, facing +Z. Rotate around Y to change direction. */
  root: Group;
  /** Child of root that poses may turn independently of the facing direction. */
  body: Group;
  joints: Record<JointName, Group>;
  hipHeight: number;
  /** Spell effect, placed and sized by poses; hidden unless a pose shows it. */
  fx: Group;
  /** Sack carried over a shoulder; hidden unless a pose shows it, on the side it names. */
  load: Group;
  /** Ground shadow, if the unit has one; stays on the ground and shrinks as the hips rise. */
  shadow: Mesh | null;
  /** What each hand holds; hidden while a pose has it thrown. */
  grips: Record<Hand, Group>;
  /** A gun's muzzle flash and smoke, per hand holding one; shown when a pose fires it. */
  muzzles: Partial<Record<Hand, { flash: Object3D; smoke: Object3D }>>;
  /** Middle of the head in the head joint's space, and its size, headgear aside; framed by portraits. */
  skull: { center: [number, number, number]; size: number };
  /** A second pair of arms, each joint copying one of the first pair's with the shoulder splayed out (degrees). */
  extraArms: { src: Group; dst: Group; splay: number }[];
  /** How far the torso is bent forward (radians); the head and arms are turned back to make up for it. */
  stoop: number;
}

interface Outfit {
  torso: RampName;
  pelvis: RampName;
  upperArm: RampName;
  forearm: RampName;
  thigh: RampName;
  shin: RampName;
  tabard: boolean;
  pauldrons: boolean;
  /** Cloth down to the ankles: a flared skirt over the thighs and wide sleeves. */
  robe: boolean;
}

function outfit(p: UnitParams): Outfit {
  switch (p.armor) {
    case 'none':
      return { torso: p.cloth, pelvis: p.cloth, upperArm: p.skin, forearm: p.skin, thigh: 'leather', shin: 'leather', tabard: false, pauldrons: false, robe: false };
    case 'leather':
      return { torso: 'leather', pelvis: p.cloth, upperArm: p.skin, forearm: 'leather', thigh: p.cloth, shin: 'leather', tabard: false, pauldrons: false, robe: false };
    case 'chain':
      return { torso: p.metal, pelvis: p.cloth, upperArm: p.metal, forearm: 'leather', thigh: 'leather', shin: 'leather', tabard: true, pauldrons: false, robe: false };
    case 'plate':
      return { torso: p.metal, pelvis: p.cloth, upperArm: p.metal, forearm: p.metal, thigh: p.metal, shin: p.metal, tabard: true, pauldrons: true, robe: false };
    case 'robe':
      return { torso: p.cloth, pelvis: p.cloth, upperArm: p.cloth, forearm: p.cloth, thigh: p.cloth, shin: p.cloth, tabard: false, pauldrons: false, robe: true };
    case 'scale':
      return { torso: p.metal, pelvis: p.cloth, upperArm: p.metal, forearm: 'leather', thigh: p.cloth, shin: 'leather', tabard: false, pauldrons: false, robe: false };
    case 'brigandine':
      return { torso: p.cloth, pelvis: p.cloth, upperArm: 'leather', forearm: p.metal, thigh: 'leather', shin: p.metal, tabard: false, pauldrons: false, robe: false };
    case 'hide':
      return { torso: 'fur', pelvis: 'leather', upperArm: p.skin, forearm: 'fur', thigh: 'leather', shin: 'fur', tabard: false, pauldrons: false, robe: false };
    case 'gambeson':
      return { torso: 'bone', pelvis: p.cloth, upperArm: 'bone', forearm: 'bone', thigh: p.cloth, shin: 'leather', tabard: false, pauldrons: false, robe: false };
    case 'samurai':
      return { torso: p.cloth, pelvis: 'dark', upperArm: 'dark', forearm: p.metal, thigh: 'dark', shin: p.metal, tabard: false, pauldrons: false, robe: false };
    case 'ornate':
      return { torso: p.metal, pelvis: p.cloth, upperArm: p.metal, forearm: p.metal, thigh: p.metal, shin: p.metal, tabard: false, pauldrons: true, robe: false };
    case 'rags':
      return { torso: 'tawny', pelvis: 'tawny', upperArm: p.skin, forearm: p.skin, thigh: 'tawny', shin: p.skin, tabard: false, pauldrons: false, robe: false };
    case 'habit':
      return { torso: 'hair', pelvis: 'hair', upperArm: 'hair', forearm: 'hair', thigh: 'hair', shin: 'hair', tabard: false, pauldrons: false, robe: true };
    case 'bone':
      return { torso: 'leather', pelvis: 'leather', upperArm: p.skin, forearm: 'leather', thigh: 'leather', shin: 'bone', tabard: false, pauldrons: false, robe: false };
  }
}

/** A skeleton or a golem wearing nothing is bone or stone all over: no clothes over the hips and legs. */
function bareBones(p: UnitParams, o: Outfit): Outfit {
  return (p.body === 'skeleton' || p.body === 'golem') && p.armor === 'none' ? { ...o, torso: p.skin, pelvis: p.skin, thigh: p.skin, shin: p.skin } : o;
}

export function buildHumanoid(p: UnitParams, mats: MaterialLibrary): Humanoid {
  const b = new PartBuilder(mats);
  const dims = bodyDims(p);
  const { thigh, shin, footH, legT, torsoLen, torsoW, hipW, torsoD, upperArm, forearm, armT, head, hipDrop, hipHeight } = dims;
  const o = bareBones(p, outfit(p));
  const skeleton = p.body === 'skeleton';
  // a skeleton's bare limbs are thin bones
  const limb = (ramp: RampName) => (skeleton && ramp === p.skin ? 0.5 : 1);
  const legless = p.body === 'ghost';
  const items = handItems(p);

  const joints = Object.fromEntries(JOINTS.map((name) => [name, new Group()])) as Record<JointName, Group>;
  for (const [name, g] of Object.entries(joints)) g.name = name;
  const root = new Group();
  root.name = 'unit';
  const link = (parent: Object3D, child: Group, pos: [number, number, number]) => {
    child.position.set(...pos);
    child.userData.rest = child.position.clone();
    parent.add(child);
  };

  const body = new Group();
  root.add(body);
  const { hips, spine } = joints;
  link(body, hips, [0, hipHeight, 0]);
  markBody(b.box(hips, o.pelvis, [hipW * 0.9, 0.16, torsoD * 0.95], [0, 0, 0]));
  if (o.robe && !legless) {
    // flares from the waist to the knees; the cloth-covered shins below read as its hem
    const skirt = thigh * 0.95;
    b.taper(hips, o.torso, hipW * 0.6, hipW * 0.8, skirt, [0, 0.04 - skirt / 2, 0]).scale.z = torsoD / hipW;
  }

  link(hips, spine, [0, 0.06, 0]);
  if (skeleton && o.torso === p.skin) {
    // a backbone and ribs in place of a chest
    markBody(b.box(spine, p.skin, [0.07, torsoLen, 0.07], [0, torsoLen / 2, -torsoD * 0.3]));
    for (const y of [0.45, 0.6, 0.75, 0.9]) markBody(b.box(spine, p.skin, [torsoW * (0.6 + 0.3 * y), 0.045, torsoD * 0.85], [0, torsoLen * y, 0]));
    markBody(b.box(spine, p.skin, [torsoW, 0.05, 0.07], [0, torsoLen - 0.02, 0]));
  } else {
    markBody(b.box(spine, o.torso, [(hipW + torsoW) / 2 * 0.88, torsoLen * 0.5, torsoD * 0.92], [0, torsoLen * 0.25, 0]));
    markBody(b.box(spine, o.torso, [torsoW, torsoLen * 0.55, torsoD], [0, torsoLen * 0.72, 0]));
  }
  if (!legless && !skeleton) b.box(spine, 'leather', [hipW * 0.92, 0.06, torsoD * 0.98], [0, 0.02, 0]); // belt
  if (p.body === 'hunchback') {
    // a big lopsided hump of several lumps, so it doesn't read as one ball: a slab up the back, a
    // knob on one shoulder blade in another colour, and a sloping base
    markBody(b.box(spine, o.torso, [torsoW * 0.95, torsoLen * 0.6, torsoD * 0.95], [torsoW * 0.08, torsoLen * 0.82, -torsoD * 0.6], [-18, 0, 7]));
    markBody(b.mesh(spine, new IcosahedronGeometry(torsoW * 0.42, 0), 'leather', [-torsoW * 0.2, torsoLen * 1.0, -torsoD * 0.75]));
    markBody(b.box(spine, o.torso, [torsoW * 0.75, torsoLen * 0.45, torsoD * 0.8], [0, torsoLen * 0.45, -torsoD * 0.65], [-32, 0, 0]));
  }
  if (p.body === 'golem') {
    for (const [x, y, r] of [[0.15, 0.7, 30], [-0.2, 0.45, -20], [0.05, 0.3, 60]]) b.box(spine, p.magic, [0.03, torsoLen * 0.3, 0.02], [x * torsoW, torsoLen * y, torsoD / 2 + 0.01], [0, 0, r]);
  }
  if (p.body === 'mummy') {
    for (const [y, r] of [[0.2, 8], [0.45, -6], [0.7, 5], [0.9, -8]]) b.box(spine, 'tawny', [torsoW * 1.02, 0.03, torsoD * 1.04], [0, torsoLen * y, 0], [0, 0, r]);
  }
  if (o.tabard) {
    b.box(spine, p.cloth, [torsoW * 0.62, torsoLen * 0.95, torsoD + 0.03], [0, torsoLen * 0.42, 0]);
  }
  if (p.back === 'quiver' || [items.L, items.R].some((i) => itemKind(i) === 'bow' || i === 'crossbow')) buildQuiver(b, spine, torsoLen, torsoD);

  // cape joints always exist so poses can set them; they're just empty without a cape
  link(spine, joints.cape, [0, torsoLen - 0.04, -torsoD / 2 - 0.04]);
  if (p.cape !== 'none') {
    // reaches about the same way down the legs whatever the proportions
    const capeLength = 0.78 * (hipHeight + 0.06 + torsoLen - 0.04);
    const upper = buildCape(b, joints.cape, joints.capeTip, p.cape, p.capeColor, torsoW, capeLength);
    link(joints.cape, joints.capeTip, [0, -upper, 0]);
    if (p.cape === 'broad') {
      // mantle over the shoulders and arms, with a standing collar behind the neck
      b.box(spine, p.capeColor, [torsoW * 1.45, 0.1, torsoD * 1.05], [0, torsoLen - 0.03, -torsoD * 0.05]);
      b.box(spine, p.capeColor, [torsoW * 0.7, 0.14, 0.05], [0, torsoLen + 0.06, -torsoD / 2 - 0.02]);
    } else {
      // shoulder drape
      b.box(spine, p.capeColor, [torsoW * 1.08, 0.07, torsoD * 0.7], [0, torsoLen - 0.02, -torsoD * 0.18]);
    }
    b.box(spine, p.metal, [0.07, 0.07, 0.04], [0, torsoLen - 0.08, torsoD / 2 + 0.01]); // clasp under the chin
  } else {
    link(joints.cape, joints.capeTip, [0, 0, 0]);
  }

  // over the left shoulder, hanging down the back; poses move it to the right one
  const load = new Group();
  load.name = 'load';
  load.visible = false;
  // big enough to read at 32 px: about the size of the torso, bulging over the shoulder
  load.position.set(torsoW * 0.3, torsoLen + 0.04, -torsoD * 0.3);
  load.userData.x = load.position.x;
  spine.add(load);
  b.box(load, 'bone', [torsoW * 0.8, torsoLen * 0.8, torsoD * 1.15], [0, -torsoLen * 0.1, -torsoD * 0.25], [-15, 0, 0]);
  b.box(load, 'leather', [torsoW * 0.3, 0.07, torsoD * 0.5], [0, torsoLen * 0.32, torsoD * 0.05]); // tied neck

  // a hunchback's head is thrust forward and down from the hump
  link(spine, joints.head, p.body === 'hunchback' ? [0, torsoLen - 0.08, torsoD * 0.15] : [0, torsoLen, 0]);
  markBody(b.box(joints.head, p.skin, [head * 0.45, 0.06, head * 0.45], [0, 0.03, 0])); // neck
  const headCenter = 0.05 + head / 2;
  markBody(b.box(joints.head, p.skin, [head, head * 1.05, head], [0, headCenter, 0]));
  buildHelmet(b, joints.head, p.helmet, { size: head, centerY: headCenter }, p);
  buildFace(b, joints.head, { size: head, centerY: headCenter }, p);
  buildHorns(b, joints.head, { size: head, centerY: headCenter }, p);
  if (skeleton) {
    // eye sockets, a nose hole and a row of teeth
    for (const side of [1, -1]) b.feature(eyeOf(side), b.box(joints.head, 'dark', [head * 0.26, head * 0.22, 0.02], [side * head * 0.22, headCenter + head * 0.05, head / 2 + 0.005]));
    b.feature(Detail.Mouth, b.box(joints.head, 'dark', [head * 0.12, head * 0.14, 0.02], [0, headCenter - head * 0.14, head / 2 + 0.005]));
    b.feature(Detail.Mouth, b.box(joints.head, 'dark', [head * 0.55, head * 0.05, 0.02], [0, headCenter - head * 0.33, head / 2 + 0.005]));
  }
  if (p.body === 'mummy') {
    for (const [y, r] of [[0.35, 8], [0.12, -6], [-0.2, 5], [-0.4, -8]]) b.box(joints.head, 'tawny', [head * 1.03, head * 0.06, head * 1.03], [0, headCenter + head * y, 0], [0, 0, r]);
  }
  if (p.body === 'golem') b.box(joints.head, p.magic, [head * 0.04, head * 0.4, 0.02], [-head * 0.3, headCenter + head * 0.2, head / 2 + 0.01], [0, 0, 20]);
  if (p.glowEyes) {
    for (const side of [1, -1]) b.feature(eyeOf(side), b.box(joints.head, p.magic, [head * 0.2, head * 0.13, 0.03], [side * head * 0.22, headCenter + head * 0.05, head / 2 + 0.01]));
  }

  /** Upper arm, forearm and fist; a skeleton's bare bones are thin, a golem's fists huge. */
  const fist = p.body === 'golem' ? 1.35 : 1;
  const buildArm = (shoulder: Group, elbow: Group, hand: Group, up: RampName, fore: RampName, handRamp: RampName) => {
    markBody(b.box(shoulder, up, [armT * limb(up), upperArm, armT * limb(up)], [0, -upperArm / 2, 0]));
    link(shoulder, elbow, [0, -upperArm, 0]);
    markBody(b.box(elbow, fore, [armT * 0.92 * limb(fore), forearm, armT * 0.92 * limb(fore)], [0, -forearm / 2, 0]));
    link(elbow, hand, [0, -forearm, 0]);
    markBody(b.box(hand, handRamp, [armT * 1.15 * fist, armT * 1.15 * fist, armT * 1.15 * fist], [0, -armT * 0.4, 0]));
  };

  const grips = {} as Record<Hand, Group>;
  const muzzles: Humanoid['muzzles'] = {};
  for (const side of ['L', 'R'] as const) {
    const x = (side === 'L' ? 1 : -1) * (torsoW / 2 + armT / 2);
    const shoulder = joints[`shoulder${side}`];
    const elbow = joints[`elbow${side}`];
    const hand = joints[`hand${side}`];
    link(spine, shoulder, [x, torsoLen - armT * 0.6, 0]);
    const iron = side === 'L' && p.arms === 'prosthetic';
    const forearmRamp = iron ? p.metal : o.forearm;
    buildArm(shoulder, elbow, hand, o.upperArm, forearmRamp, iron ? p.metal : p.skin);
    if (o.pauldrons) b.box(shoulder, p.metal, [armT * 1.6, armT * 0.9, armT * 1.6], [0, 0, 0]);
    if (p.body === 'golem') b.box(shoulder, p.skin, [armT * 1.35, armT * 1.1, armT * 1.35], [0, armT * 0.2, 0], [0, 30, 10]);
    if (p.body === 'mummy') b.box(elbow, 'tawny', [armT * 1.0, 0.03, armT * 1.0], [0, -forearm * 0.5, 0], [0, 0, 12]);
    if (o.robe) b.box(elbow, o.torso, [armT * 1.4, forearm * 0.45, armT * 1.4], [0, -forearm * 0.72, 0]); // bell sleeve
    if (iron) b.box(elbow, 'dark', [armT * 1.05, armT * 0.3, armT * 1.05], [0, 0, 0]); // the strap at the elbow

    const grip = new Group();
    grip.name = `grip${side}`;
    grip.position.y = -armT * 0.4;
    hand.add(grip);
    grips[side] = grip;
    const item = items[side];
    switch (itemKind(item)) {
      case 'chop':
      case 'thrust':
      case 'staff':
      case 'heavy':
      case 'throw':
        buildWeapon(b, grip, item as WeaponItem, p);
        break;
      case 'shield':
        buildShield(b, grip, item as ShieldItem, SHIELD_FOREARM_PITCH, side === 'L' ? 1 : -1, p);
        break;
      case 'bow':
        buildBow(b, grip, item === 'longbow' ? 1.45 : 1);
        break;
      case 'shouldered':
        if (item === 'musket') buildMusket(b, grip, p);
        else buildCrossbow(b, grip, p);
        break;
      case 'pistol':
        buildPistol(b, grip, p);
        break;
      case 'orb':
        buildOrb(b, grip, item as OrbItem, p);
        break;
    }
    const flash = grip.getObjectByName('flash');
    const smoke = grip.getObjectByName('smoke');
    if (flash && smoke) muzzles[side] = { flash, smoke };
  }

  // a second pair of arms under the first, empty-handed, copying its every move
  const extraArms: Humanoid['extraArms'] = [];
  if (p.body === 'fourArms') {
    for (const side of ['L', 'R'] as const) {
      const x = (side === 'L' ? 1 : -1) * (torsoW / 2 + armT / 2);
      const [shoulder, elbow, hand] = [new Group(), new Group(), new Group()];
      link(spine, shoulder, [x, torsoLen * 0.45, 0]);
      buildArm(shoulder, elbow, hand, o.upperArm, o.forearm, p.skin);
      extraArms.push(
        { src: joints[`shoulder${side}`], dst: shoulder, splay: LOWER_SPLAY },
        { src: joints[`elbow${side}`], dst: elbow, splay: 0 },
        { src: joints[`hand${side}`], dst: hand, splay: 0 },
      );
    }
  }

  // a ghost's legs are joints without meshes, so every pose still works on it
  for (const side of ['L', 'R'] as const) {
    const x = (side === 'L' ? 1 : -1) * hipW * 0.24;
    const hip = joints[`hip${side}`];
    const knee = joints[`knee${side}`];
    link(hips, hip, [x, -hipDrop, 0]);
    link(hip, knee, [0, -thigh, 0]);
    if (legless) continue;
    const wear = buildLegWear(b, knee, side, p, dims);
    markBody(b.box(hip, o.thigh, [legT * limb(o.thigh), thigh, legT * limb(o.thigh)], [0, -thigh / 2, 0]));
    if (wear.shin) markBody(b.box(knee, o.shin, [legT * 0.92 * limb(o.shin), shin, legT * 0.92 * limb(o.shin)], [0, -shin / 2, 0]));
    if (wear.foot) b.box(knee, wear.foot, [legT * 1.05, footH, legT * 1.7], [0, -shin - footH / 2, legT * 0.3]); // foot
    if (p.body === 'mummy') b.box(knee, 'tawny', [legT * 0.96, 0.03, legT * 0.96], [0, -shin * 0.5, 0], [0, 0, -10]);
  }

  buildGear(b, { ...joints }, p, dims);
  buildArmorExtras(b, { ...joints }, p, dims);

  const ghost = p.body === 'ghost';
  // the wisp narrows to a point well short of the ground, leaving a gap over the shadow
  link(hips, joints.tail, [0, -0.04, 0]);
  if (ghost) {
    const length = 0.8 * hipHeight;
    const upper = 0.45 * length;
    const lower = length - upper;
    const r = hipW * 0.5;
    b.taper(joints.tail, o.pelvis, r, r * 0.8, upper, [0, -upper / 2, 0]);
    link(joints.tail, joints.tailTip, [0, -upper, 0]);
    b.taper(joints.tailTip, o.pelvis, r * 0.8, 0.03, lower, [0, -lower / 2, 0]);
  } else {
    link(joints.tail, joints.tailTip, [0, 0, 0]);
  }

  let shadow: Mesh | null = null;
  if (p.shadow) {
    // on the root, so it neither turns nor rises with the body
    shadow = b.mesh(root, new CylinderGeometry(0.3 * p.bulk, 0.3 * p.bulk, 0.01, 12), 'dark', [0, 0.005, 0]);
    shadow.name = 'shadow';
  }

  const fx = new Group();
  fx.name = 'fx';
  fx.visible = false;
  body.add(fx);
  // a node of its own, so a ring can do without it
  const orb = new Group();
  orb.name = 'orb';
  fx.add(orb);
  b.mesh(orb, new IcosahedronGeometry(0.17, 0), p.magic);
  // sparks around the orb: a tilted ring of small cubes
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.box(fx, p.magic, [0.07, 0.07, 0.07], [Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0], [45, 45, 0]);
  }

  if (p.rusty) mats.rustMetal(root);
  return { root, body, joints, hipHeight, fx, load, shadow, grips, muzzles, skull: { center: [0, headCenter, 0], size: head * 1.05 }, extraArms, stoop: p.body === 'hunchback' ? STOOP * DEG : 0 };
}

export function applyPose(unit: Humanoid, pose: Pose): void {
  for (const name of JOINTS) {
    const j = unit.joints[name];
    const [pitch, yaw, roll] = pose.joints[name] ?? [0, 0, 0];
    const mirror = name.endsWith('R') ? -1 : 1;
    j.rotation.set(-pitch * DEG, mirror * yaw * DEG, mirror * roll * DEG);
    j.position.copy(j.userData.rest);
  }
  if (unit.stoop) {
    // bent forward from the hips, the head lifted a little to look ahead and the arms hanging on down
    unit.joints.spine.rotation.x += unit.stoop;
    unit.joints.head.rotation.x -= unit.stoop * 0.5;
    unit.joints.shoulderL.rotation.x -= unit.stoop * 0.7;
    unit.joints.shoulderR.rotation.x -= unit.stoop * 0.7;
  }
  for (const { src, dst, splay } of unit.extraArms) {
    dst.rotation.copy(src.rotation);
    dst.rotation.z += (src.name.endsWith('R') ? -1 : 1) * splay * DEG;
  }
  if (unit.extraArms.length) {
    // the first pair held well out, clear of the second
    unit.joints.shoulderL.rotation.z += UPPER_SPLAY * DEG;
    unit.joints.shoulderR.rotation.z -= UPPER_SPLAY * DEG;
  }
  unit.body.rotation.y = (pose.turn ?? 0) * DEG;
  const [x, y, z] = pose.hips ?? [0, 0, 0];
  unit.joints.hips.position.x += x;
  unit.joints.hips.position.y += y;
  unit.joints.hips.position.z += z;
  if (unit.shadow) {
    const s = Math.min(1, Math.max(0.45, 1 - 1.5 * y));
    unit.shadow.scale.set(s, 1, s);
  }

  unit.load.visible = pose.load !== undefined;
  for (const side of ['L', 'R'] as const) {
    unit.grips[side].visible = pose.thrown !== side;
    const muzzle = unit.muzzles[side];
    if (muzzle) {
      muzzle.flash.visible = pose.muzzle?.[side] === 'flash';
      muzzle.smoke.visible = pose.muzzle?.[side] === 'smoke';
    }
  }
  unit.load.position.x = (pose.load === 'R' ? -1 : 1) * unit.load.userData.x;

  const scale = pose.fx?.scale ?? 0;
  unit.fx.visible = scale > 0.01;
  if (pose.fx) {
    unit.fx.position.set(...pose.fx.pos);
    unit.fx.scale.setScalar(Math.max(scale, 0.01));
    unit.fx.rotation.set(pose.fx.ring ? Math.PI / 2 : 0, 0, (pose.fx.spin ?? 0) * DEG);
    unit.fx.getObjectByName('orb')!.scale.setScalar(pose.fx.ring ? 0 : 1);
  }
}

/**
 * Rots to a skeleton: skin to rotting flesh, then bones; clothes, belts, hair, beards and ears
 * rot away. Armour, helmets, weapons, shields and tusks are left lying with the bones.
 */
export function humanoidDecay(p: UnitParams): DecayRecipe {
  // a skeleton is bones already; a golem is stone
  if (p.body === 'skeleton' || p.body === 'golem') return { flesh: [], rotted: 'rotSkin', bare: 'bone', thin: 1, keep: [...METAL_RAMPS, 'wood', 'bone', 'dark', p.skin], soft: { rot: 'hair', bare: 'hide' } };
  return { flesh: [p.skin], rotted: 'rotSkin', bare: 'bone', thin: 0.5, keep: [...METAL_RAMPS, 'wood', 'bone', 'dark'], soft: { rot: 'hair', bare: 'hide' } };
}

export function disposeHumanoid(unit: Humanoid): void {
  disposeTree(unit.root);
}
