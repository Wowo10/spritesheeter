import { Euler, Group, Object3D, SphereGeometry, TorusGeometry, Vector3, type Mesh } from 'three';
import { markSoft } from '../render/decay';
import type { RampName } from '../render/palette';
import type { BodyDims, Face, HairStyle, Helmet, UnitParams } from './params';
import { buildHair, buildOpenHelm, HELM_RADIUS, type HeadFit, type PartBuilder } from './parts';

type V3 = [number, number, number];
const DEG = Math.PI / 180;
const SIDES = [1, -1] as const;

// --- what headgear covers ----------------------------------------------------

/** Headgear that covers the whole face, leaving only what hangs below the chin. */
export const FACE_COVERING: readonly Helmet[] = ['full', 'plagueMask', 'bascinet', 'greatHelm', 'sallet', 'barbute', 'spartan', 'gladiator', 'dragonHelm', 'executionerHood'];
/** Headgear the ears would poke through, besides those covering the face. */
export const EAR_COVERING: readonly Helmet[] = ['hood', 'turban', 'ushanka', 'kerchief', 'wimple', 'nemes', 'wolfPelt', 'bearHood', 'lionHood'];
/** Headgear that leaves the top of the head bare, so cat ears show. */
export const OPEN_TOP: readonly Helmet[] = ['none', 'crown', 'circlet', 'tiara', 'laurel', 'halo', 'headband', 'flowerCrown', 'cowl'];
/** Faces that hide the mouth, as a bandit's cloth does. */
export const MOUTH_COVERING: readonly Face[] = ['bandit', 'skullMask', 'tribalMask', 'oniMask', 'porcelainMask', 'gasMask', 'beakMask', 'veil', 'ninjaWrap', 'bandages'];

/** How far the brow of the newer headgear stands out in front of the head, as a fraction of its size. */
export function newBrow(h: Helmet): number | undefined {
  switch (h) {
    case 'kettleHat':
    case 'centurion':
    case 'wingedHelm':
    case 'orcHelm':
    case 'pot':
      return HELM_RADIUS;
    case 'bascinet':
    case 'greatHelm':
    case 'barbute':
    case 'spartan':
    case 'gladiator':
    case 'dragonHelm':
      return 0.6;
    case 'sallet':
      return 0.78;
    case 'skullHelm':
      return 0.62;
    case 'executionerHood':
    case 'ushanka':
    case 'wolfPelt':
    case 'bearHood':
    case 'lionHood':
    case 'turban':
      return 0.6;
    default:
      return undefined;
  }
}

// --- headgear ------------------------------------------------------------------

/** The newer headgear; the first ones are in parts.ts. */
export function buildMoreHelmet(b: PartBuilder, head: Object3D, kind: Helmet, fit: HeadFit, p: UnitParams): void {
  const s = fit.size;
  const cy = fit.centerY;
  const m = p.metal;
  const hair = (helmeted: boolean) => buildHair(b, head, p.hairStyle, fit, p.hair, helmeted, p.magic);
  const ring = (ramp: RampName, r: number, tube: number, y: number) => b.mesh(head, new TorusGeometry(r, tube, 4, 12), ramp, [0, y, 0], [90, 0, 0]);
  const closedHelm = () => b.box(head, m, [s * 1.14, s * 1.12, s * 1.14], [0, cy + s * 0.02, 0]);
  switch (kind) {
    // helmets
    case 'kettleHat':
      buildOpenHelm(b, head, fit, p);
      b.cylinder(head, m, s * 1.08, s * 0.06, [0, cy + s * 0.3, 0], undefined, 10);
      hair(true);
      break;
    case 'bascinet':
      // a pointed skull, mail over the neck and a pig-snout visor
      b.taper(head, m, s * 0.15, s * 0.76, s * 0.75, [0, cy + s * 0.85, 0]);
      b.box(head, m, [s * 1.12, s * 1.0, s * 1.12], [0, cy, 0]);
      b.box(head, m, [s * 1.2, s * 0.35, s * 1.2], [0, cy - s * 0.55, 0]);
      b.cone(head, m, s * 0.36, s * 0.55, [0, cy - s * 0.02, s * 0.75], [90, 0, 0]);
      for (const side of SIDES) b.box(head, 'dark', [s * 0.28, s * 0.07, s * 0.04], [side * s * 0.3, cy + s * 0.15, s * 0.58]);
      break;
    case 'greatHelm':
      b.cylinder(head, m, s * 0.76, s * 1.2, [0, cy + s * 0.05, 0], undefined, 8);
      b.box(head, 'dark', [s * 0.95, s * 0.1, s * 0.04], [0, cy + s * 0.1, s * 0.75]);
      b.box(head, 'dark', [s * 0.1, s * 0.45, s * 0.04], [0, cy - s * 0.18, s * 0.75]);
      b.box(head, p.cloth, [s * 1.0, s * 0.1, s * 1.0], [0, cy + s * 0.66, 0]); // the crest's wreath
      break;
    case 'sallet':
      b.cylinder(head, m, s * HELM_RADIUS, s * 0.6, [0, cy + s * 0.25, 0]);
      b.dome(head, m, s * HELM_RADIUS, [0, cy + s * 0.55, 0]).scale.y = 0.55;
      b.box(head, m, [s * 1.0, s * 0.14, s * 0.55], [0, cy - s * 0.02, -s * 0.72], [-20, 0, 0]); // tail
      b.box(head, 'dark', [s * 1.0, s * 0.08, s * 0.04], [0, cy + s * 0.06, s * 0.75]);
      b.box(head, m, [s * 1.05, s * 0.5, s * 0.45], [0, cy - s * 0.32, s * 0.4]); // bevor over the chin
      break;
    case 'barbute':
      closedHelm();
      b.box(head, 'dark', [s * 0.62, s * 0.12, s * 0.04], [0, cy + s * 0.12, s * 0.58]);
      b.box(head, 'dark', [s * 0.16, s * 0.5, s * 0.04], [0, cy - s * 0.15, s * 0.58]);
      break;
    case 'spartan':
      closedHelm();
      b.box(head, 'dark', [s * 0.7, s * 0.12, s * 0.04], [0, cy + s * 0.1, s * 0.58]);
      b.box(head, 'dark', [s * 0.18, s * 0.5, s * 0.04], [0, cy - s * 0.18, s * 0.58]);
      b.box(head, 'red', [s * 0.24, s * 0.45, s * 1.35], [0, cy + s * 0.82, -s * 0.12]); // horsehair crest
      break;
    case 'gladiator':
      closedHelm();
      b.cylinder(head, m, s * 0.95, s * 0.06, [0, cy + s * 0.42, 0], undefined, 10);
      b.box(head, 'dark', [s * 0.8, s * 0.5, s * 0.03], [0, cy - s * 0.02, s * 0.58]);
      for (const x of [-0.25, 0, 0.25]) b.box(head, m, [s * 0.06, s * 0.5, s * 0.05], [x * s, cy - s * 0.02, s * 0.6]);
      b.box(head, m, [s * 0.12, s * 0.45, s * 1.05], [0, cy + s * 0.82, 0]);
      break;
    case 'morion':
      b.dome(head, m, s * 0.8, [0, cy + s * 0.32, 0]).scale.y = 0.75;
      b.box(head, m, [s * 0.1, s * 0.38, s * 1.1], [0, cy + s * 0.8, 0]); // comb
      b.cylinder(head, m, s * 1.05, s * 0.05, [0, cy + s * 0.32, 0], undefined, 10).scale.x = 0.6; // boat-shaped brim
      hair(true);
      break;
    case 'centurion':
      buildOpenHelm(b, head, fit, p);
      b.box(head, 'red', [s * 1.5, s * 0.36, s * 0.22], [0, cy + s * 0.85, 0]); // transverse crest
      for (const side of SIDES) b.box(head, m, [s * 0.08, s * 0.55, s * 0.42], [side * s * 0.56, cy - s * 0.18, s * 0.15]); // cheek guards
      hair(true);
      break;
    case 'kabuto':
      b.dome(head, m, s * 0.82, [0, cy + s * 0.3, 0]).scale.y = 0.75;
      b.box(head, m, [s * 1.4, s * 0.45, s * 0.14], [0, cy - s * 0.05, -s * 0.66], [-25, 0, 0]); // neck guard
      for (const side of SIDES) b.box(head, m, [s * 0.14, s * 0.45, s * 0.9], [side * s * 0.66, cy - s * 0.05, -s * 0.05], [0, 0, side * 25]);
      for (const side of SIDES) b.box(head, 'gold', [s * 0.09, s * 0.65, s * 0.05], [side * s * 0.28, cy + s * 0.8, s * 0.6], [0, 0, -side * 25]); // horns
      hair(true);
      break;
    case 'pickelhaube':
      b.dome(head, 'dark', s * 0.78, [0, cy + s * 0.3, 0]).scale.y = 0.8;
      b.cylinder(head, 'dark', s * 0.78, s * 0.2, [0, cy + s * 0.28, 0]);
      b.cone(head, m, s * 0.09, s * 0.5, [0, cy + s * 1.15, 0]);
      b.box(head, 'dark', [s * 0.9, s * 0.05, s * 0.35], [0, cy + s * 0.2, s * 0.65]); // peak
      b.box(head, 'gold', [s * 0.3, s * 0.3, s * 0.04], [0, cy + s * 0.48, s * 0.78]);
      hair(true);
      break;
    case 'wingedHelm':
      buildOpenHelm(b, head, fit, p);
      for (const side of SIDES) {
        for (const [i, len] of [0.6, 0.48, 0.36].entries()) {
          b.box(head, 'bone', [s * 0.05, s * len, s * 0.16], [side * s * 0.8, cy + s * (0.55 + 0.05 * i), -s * (0.05 + 0.15 * i)], [-20 - 15 * i, 0, -side * 30]);
        }
      }
      hair(true);
      break;
    case 'skullHelm': {
      // a beast's skull worn over the top of the head, the face showing under its jaw
      b.box(head, 'bone', [s * 1.15, s * 0.62, s * 1.24], [0, cy + s * 0.4, 0]);
      const sockets = p.glowEyes ? p.magic : 'dark';
      for (const side of SIDES) b.box(head, sockets, [s * 0.26, s * 0.2, s * 0.03], [side * s * 0.24, cy + s * 0.42, s * 0.62]);
      b.box(head, 'dark', [s * 0.12, s * 0.12, s * 0.03], [0, cy + s * 0.26, s * 0.62]);
      b.box(head, 'bone', [s * 0.85, s * 0.08, s * 0.05], [0, cy + s * 0.12, s * 0.62]);
      hair(true);
      break;
    }
    case 'dragonHelm':
      closedHelm();
      b.box(head, m, [s * 0.7, s * 0.4, s * 0.45], [0, cy - s * 0.12, s * 0.75]); // snout
      b.box(head, 'dark', [s * 0.8, s * 0.08, s * 0.04], [0, cy + s * 0.12, s * 0.58]);
      for (const side of SIDES) b.cone(head, 'bone', s * 0.13, s * 0.75, [side * s * 0.4, cy + s * 0.72, -s * 0.35], [-60, 0, -side * 20]);
      b.box(head, m, [s * 0.1, s * 0.3, s * 1.0], [0, cy + s * 0.68, -s * 0.05]);
      break;
    case 'orcHelm':
      buildOpenHelm(b, head, fit, p);
      for (const z of [0.3, 0, -0.3]) b.cone(head, m, s * 0.1, s * 0.4, [0, cy + s * 0.82, z * s]);
      for (const side of SIDES) b.cone(head, m, s * 0.08, s * 0.3, [side * s * 0.78, cy + s * 0.35, 0], [0, 0, -side * 80]);
      hair(true);
      break;

    // cloth and hats
    case 'turban':
      b.mesh(head, new SphereGeometry(s * 0.8, 8, 6), p.cloth, [0, cy + s * 0.42, -s * 0.04]).scale.y = 0.65;
      b.cylinder(head, p.cloth, s * 0.78, s * 0.34, [0, cy + s * 0.32, 0]);
      b.box(head, 'red', [s * 0.14, s * 0.14, s * 0.05], [0, cy + s * 0.38, s * 0.8], [0, 0, 45]);
      b.box(head, 'bone', [s * 0.12, s * 0.45, s * 0.05], [0, cy + s * 0.65, s * 0.72], [-15, 0, 0]); // plume
      hair(true);
      break;
    case 'fez':
      b.taper(head, 'red', s * 0.4, s * 0.5, s * 0.5, [0, cy + s * 0.75, 0]);
      b.box(head, 'dark', [s * 0.05, s * 0.4, s * 0.05], [s * 0.3, cy + s * 0.75, -s * 0.2], [0, 0, 20]); // tassel
      hair(true);
      break;
    case 'jester': {
      b.dome(head, p.cloth, s * 0.76, [0, cy + s * 0.38, 0]).scale.y = 0.6;
      const points: [V3, V3, RampName][] = [
        [[s * 0.5, cy + s * 0.75, 0], [0, 0, -42], p.cloth],
        [[-s * 0.5, cy + s * 0.75, 0], [0, 0, 42], 'yellow'],
        [[0, cy + s * 0.85, -s * 0.4], [-42, 0, 0], p.cloth],
      ];
      for (const [pos, rot, ramp] of points) {
        b.cone(head, ramp, s * 0.22, s * 0.7, pos, rot);
        const tip = new Vector3(0, s * 0.4, 0).applyEuler(new Euler(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG)).add(new Vector3(...pos));
        b.mesh(head, new SphereGeometry(s * 0.11, 6, 4), 'gold', [tip.x, tip.y - s * 0.1, tip.z]);
      }
      hair(true);
      break;
    }
    case 'beret': {
      const top = b.mesh(head, new SphereGeometry(s * 0.72, 8, 6), p.cloth, [s * 0.1, cy + s * 0.5, -s * 0.04]);
      top.scale.y = 0.35;
      top.rotation.z = -10 * DEG;
      b.box(head, p.cloth, [s * 0.06, s * 0.1, s * 0.06], [s * 0.1, cy + s * 0.78, 0]);
      hair(true);
      break;
    }
    case 'topHat':
      b.cylinder(head, 'dark', s * 0.85, s * 0.05, [0, cy + s * 0.44, 0], undefined, 10);
      b.cylinder(head, 'dark', s * 0.6, s * 0.95, [0, cy + s * 0.92, 0]);
      b.cylinder(head, p.cloth, s * 0.62, s * 0.14, [0, cy + s * 0.55, 0]);
      hair(true);
      break;
    case 'bowler':
      b.cylinder(head, 'dark', s * 0.82, s * 0.05, [0, cy + s * 0.42, 0], undefined, 10);
      b.dome(head, 'dark', s * 0.64, [0, cy + s * 0.42, 0]).scale.y = 0.95;
      b.cylinder(head, 'leather', s * 0.65, s * 0.1, [0, cy + s * 0.5, 0]);
      hair(true);
      break;
    case 'cowboy':
      b.cylinder(head, 'leather', s * 1.15, s * 0.05, [0, cy + s * 0.42, 0], undefined, 10).scale.x = 0.85;
      for (const side of SIDES) b.box(head, 'leather', [s * 0.05, s * 0.25, s * 1.4], [side * s * 0.98, cy + s * 0.52, 0], [0, 0, side * 30]); // curled sides
      b.taper(head, 'leather', s * 0.5, s * 0.62, s * 0.5, [0, cy + s * 0.68, 0]);
      b.cylinder(head, 'dark', s * 0.63, s * 0.1, [0, cy + s * 0.5, 0]);
      hair(true);
      break;
    case 'sombrero':
      b.cylinder(head, 'tawny', s * 1.6, s * 0.05, [0, cy + s * 0.42, 0], undefined, 12);
      b.taper(head, 'tawny', s * 1.65, s * 1.55, s * 0.14, [0, cy + s * 0.5, 0]); // the rolled rim
      b.taper(head, 'tawny', s * 0.28, s * 0.6, s * 0.8, [0, cy + s * 0.82, 0]);
      b.cylinder(head, 'red', s * 0.58, s * 0.12, [0, cy + s * 0.5, 0]);
      hair(true);
      break;
    case 'conicalHat':
      b.cone(head, 'tawny', s * 1.2, s * 0.55, [0, cy + s * 0.7, 0]);
      b.box(head, 'leather', [s * 0.04, s * 0.5, s * 0.04], [s * 0.45, cy - s * 0.1, s * 0.15], [0, 0, -10]); // chin strap
      hair(true);
      break;
    case 'ushanka':
      b.box(head, 'fur', [s * 1.22, s * 0.48, s * 1.22], [0, cy + s * 0.45, 0]);
      for (const side of SIDES) b.box(head, 'fur', [s * 0.16, s * 0.6, s * 0.62], [side * s * 0.62, cy - s * 0.05, 0]);
      b.box(head, 'fur', [s * 1.12, s * 0.3, s * 0.14], [0, cy + s * 0.48, s * 0.65], [-15, 0, 0]);
      hair(true);
      break;
    case 'beanie':
      b.cylinder(head, p.cloth, s * 0.74, s * 0.22, [0, cy + s * 0.3, 0]);
      b.dome(head, p.cloth, s * 0.72, [0, cy + s * 0.4, 0]);
      b.mesh(head, new SphereGeometry(s * 0.17, 6, 4), 'bone', [0, cy + s * 1.12, 0]);
      hair(true);
      break;
    case 'nightcap':
      b.dome(head, p.cloth, s * 0.74, [0, cy + s * 0.32, 0]).scale.y = 0.8;
      b.cone(head, p.cloth, s * 0.3, s * 0.85, [s * 0.4, cy + s * 0.75, -s * 0.1], [0, 0, -70]);
      b.mesh(head, new SphereGeometry(s * 0.15, 6, 4), 'bone', [s * 0.82, cy + s * 0.5, -s * 0.1]);
      hair(true);
      break;
    case 'headband':
      b.box(head, p.cloth, [s * 1.14, s * 0.14, s * 1.14], [0, cy + s * 0.25, 0]);
      for (const side of SIDES) b.box(head, p.cloth, [s * 0.1, s * 0.35, s * 0.04], [side * s * 0.1, cy + s * 0.08, -s * 0.6], [0, 0, side * 20]);
      hair(false);
      break;
    case 'kerchief':
      b.box(head, p.cloth, [s * 1.1, s * 0.48, s * 1.1], [0, cy + s * 0.33, 0]);
      for (const side of SIDES) b.box(head, p.cloth, [s * 0.08, s * 0.7, s * 0.4], [side * s * 0.55, cy - s * 0.15, s * 0.1]);
      b.box(head, p.cloth, [s * 0.25, s * 0.2, s * 0.15], [0, cy - s * 0.58, s * 0.3]); // knot under the chin
      hair(true);
      break;
    case 'wimple':
      b.box(head, 'bone', [s * 1.2, s * 1.3, s * 1.1], [0, cy - s * 0.08, -s * 0.1]);
      b.box(head, 'dark', [s * 1.26, s * 0.36, s * 1.2], [0, cy + s * 0.48, -s * 0.04]);
      b.box(head, 'dark', [s * 1.22, s * 1.1, s * 0.16], [0, cy - s * 0.15, -s * 0.66]);
      break;
    case 'executionerHood':
      b.box(head, p.cloth, [s * 1.18, s * 1.15, s * 1.18], [0, cy + s * 0.04, 0]);
      b.cone(head, p.cloth, s * 0.6, s * 0.55, [0, cy + s * 0.88, -s * 0.05]);
      for (const side of SIDES) b.box(head, p.glowEyes ? p.magic : 'dark', [s * 0.24, s * 0.14, s * 0.03], [side * s * 0.24, cy + s * 0.06, s * 0.6]);
      break;
    case 'executionerCap':
      // a close black cap: the crown, flaps over the ears and a drop at the nape, the face left bare
      b.box(head, 'dark', [s * 1.16, s * 0.45, s * 1.16], [0, cy + s * 0.37, 0]);
      b.cone(head, 'dark', s * 0.45, s * 0.4, [0, cy + s * 0.8, -s * 0.05]);
      b.box(head, p.cloth, [s * 1.2, s * 0.1, s * 1.2], [0, cy + s * 0.18, 0]); // band in the team colour
      for (const side of SIDES) b.box(head, 'dark', [s * 0.14, s * 0.6, s * 0.5], [side * s * 0.57, cy - s * 0.02, -s * 0.12]);
      b.box(head, 'dark', [s * 1.16, s * 0.9, s * 0.16], [0, cy - s * 0.08, -s * 0.6]);
      hair(true);
      break;
    case 'cowl':
      // a hood thrown back: folds round the neck and down the back
      b.box(head, p.cloth, [s * 1.3, s * 0.32, s * 1.2], [0, cy - s * 0.62, -s * 0.12]);
      b.box(head, p.cloth, [s * 1.05, s * 0.6, s * 0.22], [0, cy - s * 0.4, -s * 0.66], [15, 0, 0]);
      hair(false);
      break;

    // ceremonial
    case 'mitre': {
      const t = b.taper(head, 'bone', s * 0.22, s * 0.62, s * 1.05, [0, cy + s * 0.95, 0]);
      t.scale.z = 0.7;
      b.box(head, 'gold', [s * 0.1, s * 0.95, s * 0.5], [0, cy + s * 0.92, 0]);
      b.cylinder(head, 'gold', s * 0.64, s * 0.12, [0, cy + s * 0.48, 0]).scale.z = 0.75;
      hair(true);
      break;
    }
    case 'nemes':
      b.box(head, 'yellow', [s * 1.2, s * 0.56, s * 1.16], [0, cy + s * 0.36, 0]);
      for (const z of [-0.3, 0, 0.3]) b.box(head, 'blue', [s * 1.22, s * 0.08, s * 0.12], [0, cy + s * 0.45, z * s]);
      for (const side of SIDES) b.box(head, 'yellow', [s * 0.3, s * 1.05, s * 0.2], [side * s * 0.52, cy - s * 0.38, s * 0.15]);
      b.box(head, 'yellow', [s * 0.6, s * 0.75, s * 0.2], [0, cy - s * 0.25, -s * 0.62]);
      b.cone(head, 'gold', s * 0.08, s * 0.25, [0, cy + s * 0.6, s * 0.62]); // the cobra
      break;
    case 'laurel':
      ring('green', s * 0.62, s * 0.07, cy + s * 0.3);
      for (const side of SIDES) for (const z of [0.3, -0.1, -0.45]) b.box(head, 'green', [s * 0.08, s * 0.18, s * 0.12], [side * s * 0.62, cy + s * 0.38, z * s], [0, 0, side * 30]);
      hair(false);
      break;
    case 'circlet':
      ring('gold', s * 0.62, s * 0.05, cy + s * 0.22);
      b.box(head, p.magic, [s * 0.12, s * 0.12, s * 0.05], [0, cy + s * 0.22, s * 0.66], [0, 0, 45]);
      hair(false);
      break;
    case 'tiara':
      ring('silver', s * 0.62, s * 0.05, cy + s * 0.3);
      b.cone(head, 'silver', s * 0.2, s * 0.35, [0, cy + s * 0.48, s * 0.55]);
      b.box(head, 'blue', [s * 0.1, s * 0.1, s * 0.05], [0, cy + s * 0.42, s * 0.68], [0, 0, 45]);
      hair(false);
      break;
    case 'halo':
      ring('holy', s * 0.45, s * 0.07, cy + s * 0.95);
      hair(false);
      break;
    case 'warBonnet':
      b.box(head, 'leather', [s * 1.12, s * 0.14, s * 1.12], [0, cy + s * 0.28, 0]);
      for (let i = 0; i < 9; i++) {
        const a = (-80 + 20 * i) * DEG;
        b.box(head, 'bone', [s * 0.1, s * 0.75, s * 0.04], [Math.sin(a) * s * 0.55, cy + s * 0.65, -Math.cos(a) * s * 0.25], [-25, 0, -Math.sin(a) * 40]);
      }
      for (let i = 0; i < 4; i++) b.box(head, i % 2 ? 'red' : 'bone', [s * 0.12, s * 0.3, s * 0.04], [0, cy - s * (0.1 + 0.28 * i), -s * 0.62]);
      hair(false);
      break;
    case 'druidAntlers':
      b.box(head, 'green', [s * 1.14, s * 0.14, s * 1.14], [0, cy + s * 0.3, 0]);
      buildAntlers(b, head, s, cy + s * 0.4, 'wood');
      hair(false);
      break;
    case 'flowerCrown': {
      ring('green', s * 0.6, s * 0.06, cy + s * 0.3);
      const petals: RampName[] = ['yellow', 'red', 'bone', 'purple', 'yellow', 'red'];
      petals.forEach((ramp, i) => {
        const a = (i / petals.length) * Math.PI * 2;
        b.box(head, ramp, [s * 0.16, s * 0.14, s * 0.16], [Math.sin(a) * s * 0.62, cy + s * 0.36, Math.cos(a) * s * 0.62], [0, 45, 0]);
      });
      hair(false);
      break;
    }

    // pelts and trophies
    case 'wolfPelt':
    case 'bearHood': {
      const bear = kind === 'bearHood';
      const fur: RampName = bear ? 'hair' : 'fur';
      b.box(head, fur, [s * 1.18, s * 0.55, s * 1.22], [0, cy + s * 0.42, 0]);
      b.box(head, fur, [s * (bear ? 0.6 : 0.45), s * 0.35, s * 0.5], [0, cy + s * 0.42, s * 0.78]); // snout
      b.box(head, 'dark', [s * 0.16, s * 0.1, s * 0.05], [0, cy + s * 0.52, s * 1.04]);
      for (const side of SIDES) {
        if (bear) b.cylinder(head, fur, s * 0.16, s * 0.08, [side * s * 0.42, cy + s * 0.78, s * 0.05], [90, 0, 0]);
        else b.cone(head, fur, s * 0.15, s * 0.38, [side * s * 0.36, cy + s * 0.85, s * 0.05]);
        b.box(head, fur, [s * 0.18, s * 0.9, s * 0.2], [side * s * 0.6, cy - s * 0.4, s * 0.2]); // forelegs over the shoulders
      }
      b.box(head, fur, [s * 1.12, s * 1.2, s * 0.2], [0, cy - s * 0.35, -s * 0.66]);
      break;
    }
    case 'lionHood':
      b.box(head, 'leather', [s * 1.45, s * 1.4, s * 0.45], [0, cy - s * 0.02, -s * 0.3]); // mane round the face
      b.box(head, 'tawny', [s * 1.15, s * 0.5, s * 1.15], [0, cy + s * 0.45, 0]);
      b.box(head, 'tawny', [s * 0.5, s * 0.32, s * 0.4], [0, cy + s * 0.45, s * 0.7]);
      for (const side of SIDES) b.cylinder(head, 'tawny', s * 0.14, s * 0.08, [side * s * 0.4, cy + s * 0.76, 0], [90, 0, 0]);
      break;
    case 'deerSkull':
      b.box(head, 'bone', [s * 0.75, s * 0.42, s * 0.9], [0, cy + s * 0.68, s * 0.12]);
      b.box(head, 'bone', [s * 0.4, s * 0.25, s * 0.5], [0, cy + s * 0.6, s * 0.7]);
      for (const side of SIDES) b.box(head, 'dark', [s * 0.14, s * 0.12, s * 0.03], [side * s * 0.25, cy + s * 0.72, s * 0.58]);
      buildAntlers(b, head, s, cy + s * 0.75, 'bone');
      hair(true);
      break;
    case 'pot':
      b.cylinder(head, 'blackSteel', s * 0.78, s * 0.55, [0, cy + s * 0.55, 0], undefined, 10);
      b.box(head, 'blackSteel', [s * 0.45, s * 0.08, s * 0.12], [s * 0.95, cy + s * 0.45, 0]); // handle
      hair(true);
      break;
  }
}

/** Branching antlers on either side of the head, rising from `y`. */
function buildAntlers(b: PartBuilder, head: Object3D, s: number, y: number, ramp: RampName): void {
  for (const side of SIDES) {
    b.box(head, ramp, [s * 0.08, s * 0.85, s * 0.08], [side * s * 0.48, y + s * 0.35, -s * 0.05], [0, 0, -side * 35]);
    b.box(head, ramp, [s * 0.07, s * 0.4, s * 0.07], [side * s * 0.5, y + s * 0.55, s * 0.12], [30, 0, side * 10]);
    b.box(head, ramp, [s * 0.07, s * 0.35, s * 0.07], [side * s * 0.82, y + s * 0.75, -s * 0.05], [0, 0, side * 5]);
    b.box(head, ramp, [s * 0.06, s * 0.3, s * 0.06], [side * s * 0.62, y + s * 0.85, -s * 0.05], [0, 0, -side * 40]);
  }
}

// --- hair ------------------------------------------------------------------------

/** The newer hair styles; under headgear (`helmeted`) only what hangs out below it. */
export function buildMoreHair(b: PartBuilder, head: Object3D, style: HairStyle, fit: HeadFit, ramp: RampName, helmeted: boolean, magic: RampName): void {
  const s = fit.size;
  const cy = fit.centerY;
  const soft = (size: V3, pos: V3, rot?: V3, r: RampName = ramp) => markSoft(b.box(head, r, size, pos, rot));
  const top = () => soft([s * 1.08, s * 0.32, s * 1.08], [0, cy + s * 0.4, -s * 0.02]);
  const back = () => soft([s * 1.04, s * 0.7, s * 0.3], [0, cy + s * 0.1, -s * 0.4]);
  const ball = (r: number, pos: V3, ramp2: RampName = ramp) => markSoft(b.mesh(head, new SphereGeometry(r, 6, 4), ramp2, pos));
  const lock = (r: number, length: number, pos: V3, rot: V3 = [0, 0, 0], ramp2: RampName = ramp) => markSoft(b.taper(head, ramp2, r, r * 0.6, length, pos, rot));
  if (!helmeted && !['chonmage', 'tonsure', 'scalpLock', 'wildMane', 'cornrows', 'sideShave', 'bob', 'flaming', 'snakes'].includes(style)) top();
  switch (style) {
    case 'ponytail':
      back();
      lock(s * 0.13, s * 0.7, [0, cy - s * 0.2, -s * 0.62], [-15, 0, 0]);
      break;
    case 'highPonytail':
      back();
      soft([s * 0.25, s * 0.2, s * 0.25], [0, cy + s * 0.5, -s * 0.5]);
      lock(s * 0.14, s * 0.9, [0, cy + s * 0.05, -s * 0.72], [-25, 0, 0]);
      break;
    case 'topknot':
      back();
      if (!helmeted) ball(s * 0.22, [0, cy + s * 0.72, -s * 0.05]);
      break;
    case 'chonmage':
      soft([s * 1.06, s * 0.42, s * 0.9], [0, cy + s * 0.12, -s * 0.1]);
      if (!helmeted) soft([s * 0.16, s * 0.12, s * 0.55], [0, cy + s * 0.58, 0]);
      break;
    case 'bun':
      back();
      ball(s * 0.24, [0, cy + s * 0.2, -s * 0.64]);
      break;
    case 'twinBuns':
      back();
      if (!helmeted) for (const side of SIDES) ball(s * 0.2, [side * s * 0.42, cy + s * 0.55, -s * 0.1]);
      break;
    case 'twinBraids':
      back();
      for (const side of SIDES) {
        soft([s * 0.15, s * 0.95, s * 0.15], [side * s * 0.42, cy - s * 0.55, -s * 0.05]);
        soft([s * 0.18, s * 0.08, s * 0.18], [side * s * 0.42, cy - s * 0.95, -s * 0.05], undefined, 'leather');
      }
      break;
    case 'braid':
      back();
      soft([s * 0.17, s * 1.15, s * 0.15], [0, cy - s * 0.6, -s * 0.55], [-8, 0, 0]);
      break;
    case 'pigtails':
      back();
      for (const side of SIDES) soft([s * 0.5, s * 0.17, s * 0.17], [side * s * 0.72, cy + s * 0.05, -s * 0.15], [0, 0, -side * 25]);
      break;
    case 'templeBraids':
      back();
      for (const side of SIDES) soft([s * 0.11, s * 0.75, s * 0.11], [side * s * 0.56, cy - s * 0.4, s * 0.1]);
      break;
    case 'spiky':
      back();
      if (!helmeted) {
        for (const [x, z, roll, pitch] of [[0, 0, 0, 0], [0.3, 0, -35, 0], [-0.3, 0, 35, 0], [0, -0.3, 0, -35], [0, 0.25, 0, 30]]) {
          markSoft(b.cone(head, ramp, s * 0.14, s * 0.42, [x * s, cy + s * 0.7, z * s], [pitch, 0, roll]));
        }
      }
      break;
    case 'wildMane':
      if (!helmeted) soft([s * 1.35, s * 0.45, s * 1.3], [0, cy + s * 0.42, -s * 0.05]);
      soft([s * 1.4, s * 1.4, s * 0.4], [0, cy - s * 0.15, -s * 0.45]);
      for (const side of SIDES) soft([s * 0.2, s * 1.1, s * 0.6], [side * s * 0.62, cy - s * 0.1, -s * 0.12]);
      break;
    case 'curtains':
      back();
      for (const side of SIDES) soft([s * 0.15, s * 0.85, s * 0.5], [side * s * 0.56, cy - s * 0.1, s * 0.05]);
      break;
    case 'bob':
      soft([s * 1.18, s * (helmeted ? 0.6 : 0.95), s * 1.12], [0, cy + s * (helmeted ? -0.1 : 0.05), -s * 0.08]);
      if (!helmeted) soft([s * 1.0, s * 0.18, s * 0.1], [0, cy + s * 0.34, s * 0.5]);
      break;
    case 'pompadour':
      back();
      if (!helmeted) soft([s * 0.9, s * 0.38, s * 0.6], [0, cy + s * 0.68, s * 0.25], [15, 0, 0]);
      break;
    case 'dreadlocks':
      back();
      for (let i = 0; i < 8; i++) {
        const a = (-110 + (220 * i) / 7) * DEG;
        soft([s * 0.13, s * 1.0, s * 0.13], [Math.sin(a) * s * 0.58, cy - s * 0.3, -Math.cos(a) * s * 0.5]);
      }
      break;
    case 'cornrows':
      if (!helmeted) for (const x of [-0.33, -0.11, 0.11, 0.33]) soft([s * 0.15, s * 0.12, s * 1.08], [x * s, cy + s * 0.55, -s * 0.02]);
      soft([s * 1.0, s * 0.3, s * 0.2], [0, cy + s * 0.2, -s * 0.5]);
      break;
    case 'fringe':
      back();
      if (!helmeted) soft([s * 0.55, s * 0.5, s * 0.08], [s * 0.22, cy + s * 0.15, s * 0.53]);
      break;
    case 'sideShave':
      if (!helmeted) soft([s * 0.75, s * 0.34, s * 1.08], [s * 0.17, cy + s * 0.4, -s * 0.02]);
      soft([s * 0.14, s * 0.9, s * 0.6], [s * 0.56, cy - s * 0.05, -s * 0.12]);
      soft([s * 0.55, s * 0.6, s * 0.3], [s * 0.22, cy + s * 0.1, -s * 0.4]);
      break;
    case 'tonsure':
      if (!helmeted) soft([s * 1.08, s * 0.2, s * 0.12], [0, cy + s * 0.32, s * 0.5]);
      soft([s * 1.08, s * 0.45, s * 0.12], [0, cy + s * 0.2, -s * 0.5]);
      for (const side of SIDES) soft([s * 0.12, s * 0.4, s * 1.08], [side * s * 0.5, cy + s * 0.22, 0]);
      break;
    case 'scalpLock':
      if (!helmeted) soft([s * 0.22, s * 0.2, s * 0.3], [0, cy + s * 0.55, -s * 0.2]);
      lock(s * 0.09, s * 1.0, [0, cy - s * 0.05, -s * 0.62], [-10, 0, 0]);
      break;
    case 'flaming':
      // fire in place of hair: it glows, and is gone when it dies
      for (const [x, z, h] of helmeted ? [[0, -0.5, 0.4], [0.3, -0.45, 0.3], [-0.3, -0.45, 0.3]] : [[0, 0, 0.75], [0.3, 0.1, 0.5], [-0.3, 0.1, 0.5], [0, -0.35, 0.6], [0.25, -0.3, 0.45], [-0.25, -0.3, 0.45]]) {
        b.cone(head, 'fire', s * 0.2, s * h, [x * s, cy + s * (helmeted ? 0.3 : 0.55) + (s * h) / 2, z * s]);
      }
      break;
    case 'smoking':
      back();
      for (const [x, y, z, r] of helmeted ? [[0, 0.5, -0.7, 0.18]] : [[0.15, 0.75, 0, 0.2], [-0.2, 0.95, -0.1, 0.17], [0.05, 1.15, -0.2, 0.14]]) ball(r * s, [x * s, cy + y * s, z * s], 'fur');
      break;
    case 'floating':
      back();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        soft([s * 0.13, s * 0.6, s * 0.13], [Math.sin(a) * s * 0.38, cy + s * (helmeted ? 0.4 : 0.75), Math.cos(a) * s * 0.38 - s * (helmeted ? 0.3 : 0.05)], [Math.cos(a) * 25, 0, -Math.sin(a) * 25]);
      }
      break;
    case 'crystal':
      back();
      if (!helmeted) {
        for (const [x, z, roll, pitch, h] of [[0, 0, 0, 0, 0.6], [0.3, 0, -30, 0, 0.45], [-0.3, 0, 30, 0, 0.45], [0, -0.3, 0, -30, 0.5]]) {
          b.cone(head, magic, s * 0.13, s * h, [x * s, cy + s * 0.65, z * s], [pitch, 0, roll]);
        }
      }
      break;
    case 'snakes':
      for (let i = 0; i < 7; i++) {
        const a = (-120 + (240 * i) / 6) * DEG;
        const tilt: V3 = [-Math.cos(a) * 40, 0, -Math.sin(a) * 40];
        const base: V3 = [Math.sin(a) * s * 0.4, cy + s * (helmeted ? 0.1 : 0.5), -Math.cos(a) * s * 0.4];
        if (helmeted && Math.abs(a) < 60 * DEG) continue;
        lock(s * 0.08, s * 0.55, base, helmeted ? [-(180 - Math.cos(a) * 40), 0, 0] : tilt);
        const tip = new Vector3(0, s * 0.3, 0).applyEuler(new Euler(tilt[0] * DEG, 0, tilt[2] * DEG));
        if (!helmeted) soft([s * 0.14, s * 0.1, s * 0.18], [base[0] + tip.x, base[1] + tip.y, base[2] + tip.z]);
      }
      break;
  }
}

// --- faces -----------------------------------------------------------------------

/** The newer face pieces, under no full helm or mask. */
export function buildMoreFace(b: PartBuilder, head: Object3D, fit: HeadFit, p: UnitParams): void {
  const s = fit.size;
  const cy = fit.centerY;
  const eyeX = s * 0.22;
  const eyeY = cy + s * 0.05;
  const front = s / 2;
  const eyes = p.glowEyes ? p.magic : 'dark';
  const plate = (ramp: RampName, size: V3, y = cy) => b.box(head, ramp, size, [0, y, front + size[2] / 2]);
  const holes = (ramp: RampName, z: number) => {
    for (const side of SIDES) b.box(head, ramp, [s * 0.22, s * 0.16, 0.02], [side * eyeX, eyeY, z]);
  };
  const ring = (ramp: RampName, r: number, pos: V3, rot?: V3) => b.mesh(head, new TorusGeometry(r, s * 0.05, 4, 8), ramp, pos, rot);
  switch (p.face) {
    case 'skullMask':
      plate('bone', [s * 1.06, s * 1.0, s * 0.06]);
      holes(eyes, front + s * 0.07);
      b.box(head, 'dark', [s * 0.12, s * 0.14, 0.02], [0, cy - s * 0.12, front + s * 0.07]);
      b.box(head, 'dark', [s * 0.6, s * 0.06, 0.02], [0, cy - s * 0.32, front + s * 0.07]);
      break;
    case 'tribalMask':
      plate('wood', [s * 0.92, s * 1.25, s * 0.07], cy - s * 0.05);
      holes(eyes, front + s * 0.08);
      for (const side of SIDES) b.box(head, 'red', [s * 0.08, s * 0.5, 0.02], [side * s * 0.3, cy - s * 0.3, front + s * 0.08]);
      b.box(head, 'yellow', [s * 0.7, s * 0.08, 0.02], [0, cy + s * 0.3, front + s * 0.08]);
      break;
    case 'dominoMask':
      plate('dark', [s * 0.95, s * 0.24, s * 0.04], eyeY);
      for (const side of SIDES) b.box(head, p.glowEyes ? p.magic : p.skin, [s * 0.12, s * 0.09, 0.02], [side * eyeX, eyeY, front + s * 0.05]);
      break;
    case 'oniMask':
      plate('red', [s * 1.06, s * 1.0, s * 0.07]);
      holes(p.glowEyes ? p.magic : 'gold', front + s * 0.08);
      for (const side of SIDES) {
        b.box(head, 'dark', [s * 0.3, s * 0.07, 0.02], [side * eyeX, eyeY + s * 0.15, front + s * 0.08], [0, 0, side * 20]);
        b.cone(head, 'bone', s * 0.07, s * 0.2, [side * s * 0.2, cy - s * 0.42, front + s * 0.08], [180, 0, 0]);
        b.cone(head, 'bone', s * 0.08, s * 0.3, [side * s * 0.3, cy + s * 0.62, front - s * 0.05]);
      }
      break;
    case 'porcelainMask':
      plate('bone', [s * 1.0, s * 1.02, s * 0.05]);
      holes(eyes, front + s * 0.06);
      b.box(head, 'red', [s * 0.18, s * 0.07, 0.02], [0, cy - s * 0.3, front + s * 0.06]);
      break;
    case 'gasMask':
      b.box(head, 'leather', [s * 1.04, s * 0.55, s * 1.04], [0, cy - s * 0.2, 0]);
      b.cylinder(head, 'fur', s * 0.16, s * 0.22, [0, cy - s * 0.3, front + s * 0.12], [90, 0, 0]);
      for (const side of SIDES) b.cylinder(head, p.glowEyes ? p.magic : 'ghost', s * 0.13, s * 0.08, [side * eyeX, eyeY, front + s * 0.04], [90, 0, 0]);
      b.box(head, 'leather', [s * 1.04, s * 0.12, s * 1.04], [0, eyeY, 0]);
      break;
    case 'beakMask':
      plate('leather', [s * 0.95, s * 0.5, s * 0.06], eyeY);
      holes(eyes, front + s * 0.07);
      b.cone(head, 'tawny', s * 0.16, s * 0.55, [0, cy - s * 0.15, front + s * 0.28], [100, 0, 0]);
      break;
    case 'veil':
      plate(p.cloth, [s * 1.04, s * 0.48, s * 0.04], cy - s * 0.26);
      for (const x of [-0.3, -0.1, 0.1, 0.3]) b.box(head, 'gold', [s * 0.08, s * 0.08, 0.02], [x * s, cy - s * 0.04, front + s * 0.05]);
      break;
    case 'ninjaWrap':
      b.box(head, p.cloth, [s * 1.08, s * 0.5, s * 1.08], [0, cy - s * 0.3, 0]);
      b.box(head, p.cloth, [s * 1.08, s * 0.36, s * 1.08], [0, cy + s * 0.38, 0]);
      break;
    case 'bandages':
      for (const [y, roll] of [[0.35, 8], [0.18, -6], [-0.15, 5], [-0.32, -8]]) b.box(head, 'bone', [s * 1.06, s * 0.13, s * 1.06], [0, cy + y * s, 0], [0, 0, roll]);
      b.box(head, 'bone', [s * 0.3, s * 0.2, 0.02], [eyeX, eyeY, front + s * 0.04]);
      break;
    case 'tattoos':
      for (const side of SIDES) {
        b.box(head, 'blue', [s * 0.07, s * 0.3, 0.02], [side * s * 0.33, cy - s * 0.15, front + 0.01]);
        b.box(head, 'blue', [s * 0.2, s * 0.07, 0.02], [side * s * 0.26, cy - s * 0.32, front + 0.01]);
      }
      b.box(head, 'blue', [s * 0.07, s * 0.2, 0.02], [0, cy + s * 0.32, front + 0.01]);
      break;
    case 'freckles':
      for (const [x, y] of [[-0.3, -0.08], [-0.2, -0.14], [0.2, -0.14], [0.3, -0.08], [0, -0.05]]) b.box(head, 'leather', [s * 0.06, s * 0.06, 0.02], [x * s, cy + y * s, front + 0.01]);
      break;
    case 'runes':
      for (const [x, y, r] of [[0, 0.3, 45], [0.32, -0.15, 0], [-0.32, -0.15, 0]]) b.box(head, p.magic, [s * 0.1, s * 0.16, 0.02], [x * s, cy + y * s, front + 0.01], [0, 0, r]);
      break;
    case 'blush':
      for (const side of SIDES) b.box(head, 'red', [s * 0.2, s * 0.12, 0.02], [side * s * 0.3, cy - s * 0.12, front + 0.01]);
      break;
    case 'stitches':
      b.box(head, 'dark', [s * 0.5, s * 0.04, 0.02], [0, cy - s * 0.3, front + 0.01]);
      for (const x of [-0.18, -0.06, 0.06, 0.18]) b.box(head, 'dark', [s * 0.03, s * 0.14, 0.02], [x * s, cy - s * 0.3, front + 0.015]);
      b.box(head, 'dark', [s * 0.04, s * 0.6, 0.02], [-s * 0.32, cy, front + 0.01], [0, 0, 10]);
      break;
    case 'cracks':
      for (const [x, y, r, h] of [[0.25, 0.2, 25, 0.35], [0.32, -0.05, -30, 0.3], [-0.2, -0.2, 15, 0.4]]) {
        b.box(head, p.glowEyes ? p.magic : 'dark', [s * 0.04, s * h, 0.02], [x * s, cy + y * s, front + 0.01], [0, 0, r]);
      }
      break;
    case 'cyclops':
      b.box(head, 'bone', [s * 0.42, s * 0.3, 0.02], [0, eyeY + s * 0.04, front + 0.01]);
      b.box(head, eyes, [s * 0.16, s * 0.18, 0.02], [0, eyeY + s * 0.04, front + 0.02]);
      break;
    case 'noseRing':
      ring('gold', s * 0.08, [0, cy - s * 0.18, front + s * 0.05]);
      break;
    case 'pipe':
      b.box(head, 'wood', [s * 0.05, s * 0.05, s * 0.35], [s * 0.12, cy - s * 0.32, front + s * 0.15], [10, 0, 0]);
      b.cylinder(head, 'wood', s * 0.08, s * 0.16, [s * 0.12, cy - s * 0.3, front + s * 0.32]);
      break;
    case 'cigar':
      b.box(head, 'leather', [s * 0.07, s * 0.07, s * 0.32], [-s * 0.12, cy - s * 0.32, front + s * 0.14]);
      b.box(head, 'fire', [s * 0.08, s * 0.08, s * 0.05], [-s * 0.12, cy - s * 0.32, front + s * 0.31]);
      break;
    case 'straw':
      b.box(head, 'tawny', [s * 0.03, s * 0.03, s * 0.45], [s * 0.1, cy - s * 0.3, front + s * 0.2], [-10, 20, 0]);
      break;
    case 'rose':
      b.box(head, 'green', [s * 0.4, s * 0.03, s * 0.03], [0, cy - s * 0.3, front + s * 0.04]);
      b.mesh(head, new SphereGeometry(s * 0.1, 6, 4), 'red', [s * 0.24, cy - s * 0.28, front + s * 0.05]);
      break;
    case 'lipRing':
      ring('gold', s * 0.06, [s * 0.12, cy - s * 0.36, front + s * 0.03]);
      break;
    case 'gem':
      b.box(head, 'red', [s * 0.15, s * 0.15, 0.03], [0, cy + s * 0.22, front + 0.015], [0, 0, 45]);
      break;
  }
}

// --- ears and horns ----------------------------------------------------------------

/** The newer ears. Cat ears stand on top of the head, so only bare heads and open headgear show them. */
export function buildMoreEars(fit: HeadFit, p: UnitParams, spike: (ramp: RampName, r: number, h: number, base: V3, rot: V3) => Mesh): void {
  const s = fit.size;
  const cy = fit.centerY;
  for (const side of SIDES) {
    let ear: Mesh | null = null;
    switch (p.ears) {
      case 'elf':
        ear = spike(p.skin, s * 0.14, s * 0.75, [side * s * 0.42, cy + s * 0.05, -s * 0.05], [-15, 0, -side * 40]);
        break;
      case 'bat':
        ear = spike(p.skin, s * 0.28, s * 0.6, [side * s * 0.38, cy + s * 0.28, 0], [0, 0, -side * 30]);
        break;
      case 'cat':
        if (OPEN_TOP.includes(p.helmet)) ear = spike(p.hair, s * 0.18, s * 0.35, [side * s * 0.3, cy + s * 0.48, 0], [0, 0, -side * 12]);
        break;
      case 'droopy':
        ear = spike(p.skin, s * 0.17, s * 0.6, [side * s * 0.45, cy, 0], [0, 0, -side * 120]);
        break;
      case 'torn':
        ear = spike(p.skin, s * 0.16, s * (side > 0 ? 0.55 : 0.28), [side * s * 0.42, cy, -s * 0.05], [-20, 0, -side * 60]);
        break;
    }
    if (ear) markSoft(ear).scale.z = 0.5;
  }
}

/** Horns on the head; a closed helm hides them. */
export function buildHorns(b: PartBuilder, head: Object3D, fit: HeadFit, p: UnitParams): void {
  if (p.horns === 'none' || FACE_COVERING.includes(p.helmet)) return;
  const s = fit.size;
  const cy = fit.centerY;
  switch (p.horns) {
    case 'ram':
      for (const side of SIDES) b.mesh(head, new TorusGeometry(s * 0.22, s * 0.09, 4, 10, Math.PI * 1.6), 'bone', [side * s * 0.58, cy + s * 0.2, -s * 0.05], [0, 90, 0]);
      break;
    case 'demon':
      for (const side of SIDES) b.cone(head, 'dark', s * 0.13, s * 0.6, [side * s * 0.32, cy + s * 0.75, s * 0.05], [-20, 0, -side * 25]);
      break;
    case 'imp':
      for (const side of SIDES) b.cone(head, 'bone', s * 0.09, s * 0.24, [side * s * 0.25, cy + s * 0.6, s * 0.15]);
      break;
    case 'unicorn':
      b.cone(head, 'gold', s * 0.09, s * 0.65, [0, cy + s * 0.6, s * 0.55], [40, 0, 0]);
      break;
    case 'antlers':
      buildAntlers(b, head, s, cy + s * 0.35, 'bone');
      break;
    case 'antennae':
      for (const side of SIDES) {
        b.box(head, 'dark', [s * 0.04, s * 0.55, s * 0.04], [side * s * 0.18, cy + s * 0.75, s * 0.25], [25, 0, -side * 20]);
        b.mesh(head, new SphereGeometry(s * 0.07, 6, 4), 'dark', [side * s * 0.28, cy + s * 1.0, s * 0.37]);
      }
      break;
  }
}

// --- the body ----------------------------------------------------------------------

export interface GearJoints {
  hips: Object3D;
  spine: Object3D;
  shoulderL: Object3D;
  shoulderR: Object3D;
  elbowL: Object3D;
  elbowR: Object3D;
  handL: Object3D;
  handR: Object3D;
  kneeL: Object3D;
  kneeR: Object3D;
}

/** Back, wings, shoulders, chest, waist, arms and tail. Legwear is built with the legs. */
export function buildGear(b: PartBuilder, j: GearJoints, p: UnitParams, d: BodyDims): void {
  const { torsoLen: T, torsoW: W, torsoD: D, hipW, thigh, armT, forearm } = d;
  const backZ = -D / 2;
  const sp = j.spine;

  switch (p.back) {
    case 'backpack':
      b.box(sp, 'leather', [W * 0.75, T * 0.6, 0.2], [0, T * 0.5, backZ - 0.1]);
      b.box(sp, 'hair', [W * 0.76, T * 0.2, 0.21], [0, T * 0.7, backZ - 0.1]);
      b.cylinder(sp, 'bone', 0.08, W * 0.8, [0, T * 0.86, backZ - 0.1], [0, 0, 90]);
      break;
    case 'bedroll':
      b.cylinder(sp, 'tawny', 0.09, W * 1.1, [0, T * 0.85, backZ - 0.08], [0, 0, 90]);
      for (const side of SIDES) b.box(sp, 'leather', [0.03, 0.2, 0.2], [side * W * 0.3, T * 0.85, backZ - 0.08]);
      break;
    case 'backSword': {
      const g = new Group();
      g.position.set(0, T * 0.5, backZ - 0.05);
      g.rotation.z = 35 * DEG;
      sp.add(g);
      b.box(g, 'leather', [0.12, 0.8, 0.06], [0, -0.05, 0]);
      b.box(g, p.metal, [0.26, 0.05, 0.08], [0, 0.37, 0]);
      b.box(g, 'leather', [0.05, 0.18, 0.05], [0, 0.48, 0]);
      break;
    }
    case 'backShield':
      b.cylinder(sp, p.metal, 0.3, 0.04, [0, T * 0.5, backZ - 0.04], [90, 0, 0], 12);
      b.cylinder(sp, p.cloth, 0.25, 0.04, [0, T * 0.5, backZ - 0.06], [90, 0, 0], 12);
      break;
    case 'firewood':
      for (const [x, y] of [[0, 0.45], [0.06, 0.6], [-0.06, 0.6], [0, 0.75]]) b.cylinder(sp, 'wood', 0.055, W * 1.15, [x, T * y, backZ - 0.1], [0, 0, 90], 6);
      b.box(sp, 'leather', [0.04, T * 0.5, 0.25], [0, T * 0.6, backZ - 0.1]);
      break;
    case 'sack':
      b.box(sp, 'bone', [W * 0.7, T * 0.6, 0.26], [0, T * 0.45, backZ - 0.13], [-10, 0, 0]);
      b.box(sp, 'leather', [W * 0.25, 0.06, 0.12], [0, T * 0.78, backZ - 0.1]);
      break;
    case 'tank':
      for (const side of SIDES) {
        b.cylinder(sp, 'copper', 0.1, T * 0.6, [side * 0.1, T * 0.5, backZ - 0.11]);
        b.dome(sp, 'copper', 0.1, [side * 0.1, T * 0.8, backZ - 0.11]);
      }
      b.box(sp, p.magic, [0.05, T * 0.3, 0.05], [0.1, T * 0.5, backZ - 0.21]); // the gauge glass
      break;
    case 'sashimono':
      b.box(sp, 'wood', [0.03, 1.0, 0.03], [-W * 0.2, T + 0.2, backZ - 0.07]);
      b.box(sp, p.cloth, [0.3, 0.55, 0.02], [-W * 0.2 - 0.16, T + 0.38, backZ - 0.07]);
      break;
    case 'cross':
      b.box(sp, 'wood', [0.08, 0.95, 0.06], [0, T * 0.6, backZ - 0.05]);
      b.box(sp, 'wood', [0.5, 0.08, 0.06], [0, T * 0.85, backZ - 0.05]);
      break;
  }

  buildWings(b, sp, p, d);

  const shoulders = [j.shoulderL, j.shoulderR];
  switch (p.shoulders) {
    case 'pauldrons':
    case 'spikedPauldrons':
      for (const [i, sh] of shoulders.entries()) {
        b.box(sh, p.metal, [armT * 1.85, armT, armT * 1.85], [0, armT * 0.1, 0]);
        if (p.shoulders === 'spikedPauldrons') b.cone(sh, p.metal, armT * 0.3, armT * 1.0, [0, armT * 0.9, 0], [0, 0, (i ? 1 : -1) * 20]);
      }
      break;
    case 'furMantle':
      b.box(sp, 'fur', [W * 1.4, 0.15, D * 1.3], [0, T - 0.01, 0]);
      b.box(sp, 'fur', [W * 0.85, 0.12, D * 1.2], [0, T + 0.08, -D * 0.05]);
      break;
    case 'skulls':
      for (const sh of shoulders) {
        b.box(sh, 'bone', [armT * 1.3, armT * 1.2, armT * 1.3], [0, armT * 0.3, 0]);
        b.box(sh, 'dark', [armT * 0.7, armT * 0.25, 0.02], [0, armT * 0.4, armT * 0.66]);
      }
      break;
    case 'epaulettes':
      for (const sh of shoulders) {
        b.box(sh, 'gold', [armT * 1.5, armT * 0.3, armT * 1.3], [0, armT * 0.45, 0]);
        for (const z of [-0.4, 0, 0.4]) b.box(sh, 'gold', [armT * 0.15, armT * 0.5, armT * 0.15], [0, armT * 0.1, z * armT]);
      }
      break;
    case 'parrot': {
      const x = W / 2 + armT * 0.2;
      b.box(sp, 'red', [0.1, 0.16, 0.12], [x, T + 0.1, 0]);
      b.box(sp, 'red', [0.09, 0.09, 0.09], [x, T + 0.22, 0.03]);
      b.box(sp, 'yellow', [0.04, 0.05, 0.06], [x, T + 0.21, 0.1]);
      b.box(sp, 'blue', [0.06, 0.2, 0.04], [x, T + 0.0, -0.08], [-30, 0, 0]);
      break;
    }
  }

  switch (p.chest) {
    case 'tabard':
      b.box(sp, p.cloth, [W * 0.66, T * 0.95, D + 0.04], [0, T * 0.42, 0]);
      b.box(sp, 'yellow', [0.12, 0.12, D + 0.06], [0, T * 0.6, 0], [0, 0, 45]);
      break;
    case 'sash':
      b.box(sp, p.cloth, [0.1, T * 1.2, D + 0.04], [0, T * 0.55, 0], [0, 0, 40]);
      break;
    case 'bandolier':
      b.box(sp, 'leather', [0.08, T * 1.2, D + 0.04], [0, T * 0.55, 0], [0, 0, -40]);
      for (const k of [-0.25, 0, 0.25]) b.box(sp, p.metal, [0.05, 0.08, 0.04], [k * W * 0.9, T * (0.55 - k * 0.8), D / 2 + 0.03], [0, 0, -40]);
      break;
    case 'toothNecklace':
      for (const x of [-0.12, -0.06, 0, 0.06, 0.12]) b.cone(sp, 'bone', 0.025, 0.08, [x, T - 0.08 - (0.15 - Math.abs(x)) * 0.3, D / 2 + 0.02], [180, 0, 0]);
      b.box(sp, 'leather', [W * 0.6, 0.025, 0.02], [0, T - 0.04, D / 2 + 0.01]);
      break;
    case 'holySymbol':
      b.box(sp, 'gold', [0.03, 0.2, 0.02], [0, T - 0.1, D / 2 + 0.01]);
      b.box(sp, 'gold', [0.06, 0.16, 0.03], [0, T * 0.6, D / 2 + 0.02]);
      b.box(sp, 'gold', [0.12, 0.05, 0.03], [0, T * 0.63, D / 2 + 0.02]);
      break;
    case 'apron':
      b.box(sp, 'bone', [W * 0.75, T * 0.6, 0.02], [0, T * 0.45, D / 2 + 0.02]);
      b.box(j.hips, 'bone', [hipW * 0.8, thigh * 0.7, 0.02], [0, -thigh * 0.3, D / 2 + 0.03]);
      break;
    case 'breastplate':
      b.box(sp, p.metal, [W * 1.06, T * 0.5, D * 1.12], [0, T * 0.68, 0]);
      b.box(sp, p.metal, [W * 0.9, 0.04, D * 1.14], [0, T * 0.42, 0]);
      break;
  }

  switch (p.waist) {
    case 'pouches':
      for (const x of [-0.6, 0.6]) b.box(j.hips, 'leather', [0.1, 0.12, 0.08], [x * hipW * 0.6, 0.0, D / 2 + 0.03]);
      break;
    case 'potions':
      (['red', 'blue', 'venom'] as RampName[]).forEach((r, i) => {
        b.box(j.hips, r, [0.06, 0.11, 0.06], [(i - 1) * 0.09, -0.02, D / 2 + 0.04]);
        b.box(j.hips, 'leather', [0.03, 0.03, 0.03], [(i - 1) * 0.09, 0.05, D / 2 + 0.04]);
      });
      break;
    case 'kilt':
    case 'furSkirt': {
      const fur = p.waist === 'furSkirt';
      const len = thigh * (fur ? 0.75 : 0.65);
      const skirt = b.taper(j.hips, fur ? 'fur' : p.cloth, hipW * 0.6, hipW * 0.78, len, [0, 0.04 - len / 2, 0]);
      skirt.scale.z = D / hipW;
      if (!fur) b.taper(j.hips, 'dark', hipW * 0.62, hipW * 0.66, 0.04, [0, 0.04 - len * 0.35, 0]).scale.z = D / hipW;
      break;
    }
    case 'loincloth':
      for (const z of [1, -1]) b.box(j.hips, p.cloth, [hipW * 0.45, thigh * 0.75, 0.03], [0, -thigh * 0.33, z * (D / 2 + 0.02)]);
      break;
    case 'scabbard': {
      const g = new Group();
      g.position.set(hipW * 0.55, 0, 0);
      g.rotation.x = 25 * DEG;
      j.hips.add(g);
      b.box(g, 'leather', [0.06, 0.6, 0.1], [0, -0.3, 0]);
      b.box(g, p.metal, [0.07, 0.05, 0.22], [0, 0.03, 0]);
      b.box(g, 'leather', [0.05, 0.14, 0.05], [0, 0.12, 0]);
      break;
    }
    case 'keys':
      b.mesh(j.hips, new TorusGeometry(0.05, 0.012, 4, 8), 'gold', [-hipW * 0.5, -0.04, D / 4], [0, 90, 0]);
      for (const z of [-0.03, 0, 0.03]) b.box(j.hips, 'blackSteel', [0.02, 0.1, 0.02], [-hipW * 0.5, -0.12, D / 4 + z]);
      break;
  }

  switch (p.arms) {
    case 'bracers':
      for (const e of [j.elbowL, j.elbowR]) b.box(e, 'leather', [armT * 1.15, forearm * 0.5, armT * 1.15], [0, -forearm * 0.55, 0]);
      break;
    case 'bandages':
      for (const e of [j.elbowL, j.elbowR]) {
        b.box(e, 'bone', [armT * 1.0, forearm * 0.75, armT * 1.0], [0, -forearm * 0.55, 0]);
        b.box(e, 'tawny', [armT * 1.02, 0.03, armT * 1.02], [0, -forearm * 0.5, 0], [0, 0, 15]);
      }
      for (const h of [j.handL, j.handR]) b.box(h, 'bone', [armT * 1.18, armT * 0.5, armT * 1.18], [0, -armT * 0.2, 0]);
      break;
    case 'gauntlet':
      b.box(j.handR, p.metal, [armT * 1.55, armT * 1.5, armT * 1.55], [0, -armT * 0.4, 0]);
      b.taper(j.elbowR, p.metal, armT * 0.9, armT * 0.6, forearm * 0.45, [0, -forearm * 0.75, 0]);
      break;
    // a prosthetic recolours the left forearm and hand as they're built
  }

  buildTail(b, j.hips, p, d);
}

/** Wings from the shoulder blades, spread back and up; they don't flap. */
function buildWings(b: PartBuilder, spine: Object3D, p: UnitParams, d: BodyDims): void {
  if (p.wings === 'none') return;
  const { torsoLen: T, torsoD: D } = d;
  for (const side of SIDES) {
    const w = new Group();
    w.position.set(side * 0.08, T * 0.8, -D / 2 - 0.04);
    w.rotation.set(0, side * 35 * DEG, side * 20 * DEG);
    spine.add(w);
    const out = (x: number) => side * x;
    switch (p.wings) {
      case 'angel':
        b.box(w, 'bone', [0.6, 0.09, 0.05], [out(0.3), 0.08, 0]);
        for (let i = 0; i < 5; i++) {
          const len = 0.65 - 0.08 * i;
          b.box(w, 'bone', [0.12, len, 0.03], [out(0.1 + 0.12 * i), 0.08 - len / 2, -0.01]);
        }
        break;
      case 'bat':
        b.box(w, 'dark', [0.6, 0.05, 0.05], [out(0.3), 0.1, 0]);
        for (const [x, len] of [[0.6, 0.5], [0.4, 0.55], [0.2, 0.45]]) b.box(w, 'dark', [0.03, len, 0.03], [out(x), 0.1 - len / 2, 0]);
        b.box(w, 'leather', [0.58, 0.42, 0.02], [out(0.3), -0.12, -0.01]);
        break;
      case 'insect':
        b.box(w, 'ghost', [0.55, 0.16, 0.01], [out(0.28), 0.15, 0], [0, 0, side * 15]);
        b.box(w, 'ghost', [0.45, 0.14, 0.01], [out(0.24), -0.05, 0], [0, 0, -side * 15]);
        break;
      case 'fairy':
        b.box(w, 'ghost', [0.3, 0.28, 0.01], [out(0.16), 0.15, 0]);
        b.box(w, 'ghost', [0.22, 0.2, 0.01], [out(0.12), -0.1, 0]);
        break;
    }
  }
}

function buildTail(b: PartBuilder, hips: Object3D, p: UnitParams, d: BodyDims): void {
  if (p.tail === 'none') return;
  const g = new Group();
  g.position.set(0, -0.02, -d.torsoD / 2);
  hips.add(g);
  const seg = (parent: Object3D, ramp: RampName, r0: number, r1: number, len: number, pitch: number): Object3D => {
    const j = new Group();
    j.rotation.x = pitch * DEG;
    parent.add(j);
    markSoft(b.taper(j, ramp, r1, r0, len, [0, 0, -len / 2], [-90, 0, 0]));
    const end = new Group();
    end.position.z = -len;
    j.add(end);
    return end;
  };
  switch (p.tail) {
    case 'demon': {
      const a = seg(g, p.skin, 0.04, 0.03, 0.3, 40);
      const c = seg(a, p.skin, 0.03, 0.025, 0.3, -60);
      b.cone(c, 'dark', 0.07, 0.12, [0, 0, -0.04], [-90, 0, 0]);
      break;
    }
    case 'cat': {
      const a = seg(g, p.hair, 0.045, 0.04, 0.3, 30);
      seg(a, p.hair, 0.04, 0.035, 0.3, -70);
      break;
    }
    case 'lizard': {
      const a = seg(g, p.skin, 0.1, 0.07, 0.3, 50);
      seg(a, p.skin, 0.07, 0.03, 0.35, -25);
      break;
    }
    case 'fox': {
      const a = seg(g, p.hair, 0.06, 0.11, 0.25, 35);
      const c = seg(a, p.hair, 0.11, 0.08, 0.2, -30);
      markSoft(b.cone(c, 'bone', 0.08, 0.12, [0, 0, -0.04], [-90, 0, 0]));
      break;
    }
  }
}

// --- armour ----------------------------------------------------------------------

/** What the newer armours add over the outfit's colours. */
export function buildArmorExtras(b: PartBuilder, j: GearJoints, p: UnitParams, d: BodyDims): void {
  const { torsoLen: T, torsoW: W, torsoD: D, hipW, thigh, armT, upperArm, forearm } = d;
  const sp = j.spine;
  switch (p.armor) {
    case 'scale':
      for (const y of [0.45, 0.65, 0.85]) b.box(sp, p.metal, [W * 1.04, 0.05, D * 1.06], [0, T * y, 0]);
      b.taper(j.hips, p.metal, hipW * 0.6, hipW * 0.72, thigh * 0.4, [0, -thigh * 0.15, 0]).scale.z = D / hipW;
      break;
    case 'brigandine':
      for (const x of [-0.3, 0, 0.3]) for (const y of [0.35, 0.6, 0.85]) b.box(sp, p.metal, [0.03, 0.03, 0.02], [x * W, T * y, D / 2 + 0.01]);
      break;
    case 'hide':
      b.box(sp, 'fur', [W * 1.2, 0.12, D * 1.15], [0, T - 0.02, 0]);
      for (const x of [-0.3, 0, 0.3]) b.cone(sp, 'fur', 0.05, 0.12, [x * W, -0.02, D / 2], [180, 0, 0]);
      break;
    case 'gambeson':
      for (const y of [0.3, 0.5, 0.7, 0.9]) b.box(sp, 'tawny', [W * 1.01, 0.02, D * 1.02], [0, T * y, 0]);
      break;
    case 'samurai':
      for (const sh of [j.shoulderL, j.shoulderR]) b.box(sh, p.cloth, [armT * 0.4, upperArm * 0.7, armT * 2.0], [0, -upperArm * 0.25, 0]);
      for (const sh of [j.shoulderL, j.shoulderR]) b.box(sh, p.metal, [armT * 0.42, 0.03, armT * 2.02], [0, -upperArm * 0.25, 0]);
      for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        b.box(j.hips, p.cloth, [x ? 0.04 : hipW * 0.5, thigh * 0.5, z ? 0.04 : D * 0.8], [x * hipW * 0.5, -thigh * 0.2, z * (D / 2 + 0.03)]);
      }
      for (const y of [0.4, 0.6, 0.8]) b.box(sp, p.metal, [W * 1.02, 0.02, D * 1.04], [0, T * y, 0]);
      break;
    case 'ornate':
      b.box(sp, 'gold', [W * 1.02, 0.05, D * 1.04], [0, T * 0.45, 0]);
      b.box(sp, 'gold', [0.06, T * 0.5, D * 1.04], [0, T * 0.7, 0]);
      for (const sh of [j.shoulderL, j.shoulderR]) b.box(sh, 'gold', [armT * 1.7, armT * 0.15, armT * 1.7], [0, -armT * 0.4, 0]);
      break;
    case 'rags':
      for (const x of [-0.35, -0.1, 0.2, 0.38]) b.box(sp, 'tawny', [0.06, 0.12, D * 1.02], [x * W, -0.02, 0], [0, 0, x * 40]);
      for (const sh of [j.shoulderL, j.shoulderR]) b.box(sh, 'tawny', [armT * 1.2, upperArm * 0.4, armT * 1.2], [0, -upperArm * 0.2, 0]);
      break;
    case 'habit':
      b.box(sp, 'tawny', [W * 1.0, 0.04, D * 1.04], [0, 0.04, 0]); // rope belt
      b.box(sp, 'tawny', [0.03, 0.3, 0.03], [W * 0.25, -0.12, D / 2 + 0.02]);
      b.box(sp, 'hair', [W * 1.05, 0.12, D * 1.1], [0, T - 0.02, -D * 0.05]); // cowl
      break;
    case 'bone':
      for (const y of [0.5, 0.65, 0.8]) b.box(sp, 'bone', [W * 0.85, 0.04, D * 1.04], [0, T * y, 0]);
      b.box(sp, 'bone', [0.05, T * 0.5, D * 1.06], [0, T * 0.65, 0]);
      for (const sh of [j.shoulderL, j.shoulderR]) b.box(sh, 'bone', [armT * 1.4, armT * 0.9, armT * 1.4], [0, armT * 0.15, 0]);
      for (const e of [j.elbowL, j.elbowR]) b.cone(e, 'bone', armT * 0.25, armT * 0.8, [0, -forearm * 0.5, -armT * 0.6], [-90, 0, 0]);
      break;
  }
}

/** Legwear, per leg; returns the foot's ramp, or null where there's no foot (a peg). */
export function buildLegWear(b: PartBuilder, knee: Object3D, side: 'L' | 'R', p: UnitParams, d: BodyDims): { shin: boolean; foot: RampName | null } {
  const { shin, footH, legT } = d;
  switch (p.legs) {
    case 'pegLeg':
      if (side === 'R') {
        b.taper(knee, 'wood', legT * 0.32, legT * 0.22, shin + footH, [0, -(shin + footH) / 2, 0]);
        b.box(knee, 'leather', [legT * 1.0, legT * 0.5, legT * 1.0], [0, -legT * 0.1, 0]);
        return { shin: false, foot: null };
      }
      return { shin: true, foot: 'leather' };
    case 'furBoots':
      b.box(knee, 'fur', [legT * 1.15, shin * 0.25, legT * 1.15], [0, -shin * 0.78, 0]);
      return { shin: true, foot: 'fur' };
    case 'sandals':
      b.box(knee, 'leather', [legT * 1.1, footH * 0.3, legT * 1.8], [0, -shin - footH * 0.85, legT * 0.3]);
      return { shin: true, foot: p.skin };
    case 'bareFeet':
      return { shin: true, foot: p.skin };
    default:
      return { shin: true, foot: 'leather' };
  }
}

