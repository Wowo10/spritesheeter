import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { landmarkAnimations } from '../src/anim/landmark-anims';
import { MaterialLibrary } from '../src/render/materials';
import { LIGHT_RAMPS, TRIM_RAMPS, WALL_RAMPS } from '../src/unit/building-params';
import { applyLandmarkPose, buildLandmark, disposeLandmark, type Landmark } from '../src/unit/landmark';
import { LANDMARK_PRESETS, LANDMARK_ROOFS, LANDMARK_TYPES, randomLandmark, type LandmarkParams } from '../src/unit/landmark-params';

const mats = new MaterialLibrary();
const anims = landmarkAnimations();
const TIMES = [0, 0.25, 0.5, 0.75, 1];
const PRESETS = Object.values(LANDMARK_PRESETS);

function pose(lm: Landmark, p: LandmarkParams, name: string, t: number): void {
  applyLandmarkPose(lm, anims.find((a) => a.name === name)!.pose(t, p, 0));
  lm.root.updateMatrixWorld(true);
}

function meshes(root: Object3D): Mesh[] {
  const out: Mesh[] = [];
  const visit = (o: Object3D) => {
    if (!o.visible) return;
    if (o instanceof Mesh) out.push(o);
    o.children.forEach(visit);
  };
  visit(root);
  return out;
}

const bounds = (root: Object3D) => meshes(root).reduce((box, m) => box.expandByObject(m, true), new Box3());

describe('landmarks', () => {
  it('fit a 128 px frame at 14 px per unit, from any side, in every row', () => {
    const [up, down, side] = [100 / 14, 28 / 14, 64 / 14];
    const [c, s] = [Math.cos((35 * Math.PI) / 180), Math.sin((35 * Math.PI) / 180)];
    for (const p of [...PRESETS, ...Array.from({ length: 30 }, (_, i) => randomLandmark(i * 7919 + 3))]) {
      const lm = buildLandmark(p, mats);
      for (const a of anims) {
        for (const t of TIMES) {
          pose(lm, p, a.name, t);
          const at = `${p.type} (seed ${p.seed}) ${a.name} at ${t}`;
          let [hi, lo, far] = [-Infinity, -Infinity, 0];
          for (const m of meshes(lm.root)) {
            const v = m.geometry.getAttribute('position');
            const pt = new Box3().min.clone();
            for (let i = 0; i < v.count; i++) {
              pt.fromBufferAttribute(v, i).applyMatrix4(m.matrixWorld);
              const r = Math.hypot(pt.x, pt.z);
              hi = Math.max(hi, pt.y * c + r * s);
              lo = Math.max(lo, r * s - pt.y * c);
              far = Math.max(far, r);
            }
          }
          expect(hi, at).toBeLessThan(up);
          expect(lo, at).toBeLessThan(down);
          expect(far, at).toBeLessThan(side);
        }
      }
      disposeLandmark(lm);
    }
  });

  it('loops without a jump', () => {
    // where every vertex is, whichever mesh it belongs to: a quarter turn of a windmill looks the same
    const shape = (lm: Landmark) => {
      const pts = meshes(lm.root).flatMap((m) => {
        const box = new Box3().setFromObject(m, true);
        return [`${(m.material as { name: string }).name} ${[...box.min.toArray(), ...box.max.toArray()].map((n) => (Math.round(n * 50) / 50 + 0).toFixed(2)).join()}`];
      });
      return pts.sort();
    };
    for (const p of PRESETS) {
      const lm = buildLandmark({ ...p, seed: 5 }, mats);
      for (const row of ['idle', 'work']) {
        // the blinking windows' pick is their own, so it's left out
        pose(lm, p, row, 0);
        lm.lights.forEach((l) => (l.pane.visible = false));
        const start = shape(lm);
        pose(lm, p, row, 1);
        lm.lights.forEach((l) => (l.pane.visible = false));
        const end = shape(lm);
        const moved = end.filter((x, i) => x !== start[i]).length;
        // rounding may tip a few either way
        expect(moved / end.length, `${p.type} ${row}`).toBeLessThan(0.1);
      }
      disposeLandmark(lm);
    }
  });

  it('do something when they work', () => {
    for (const p of PRESETS) {
      const lm = buildLandmark(p, mats);
      const snap = (t: number) => {
        pose(lm, p, 'work', t);
        const puffs = new Set(lm.smoke.flat());
        return meshes(lm.root).filter((m) => !puffs.has(m)).map((m) => m.matrixWorld.elements.map((n) => n.toFixed(3)).join()).join('|');
      };
      expect(snap(0.2), p.type).not.toBe(snap(0.1));
      disposeLandmark(lm);
    }
  });

  it('go up from bare ground and come down into rubble', () => {
    for (const p of PRESETS) {
      const lm = buildLandmark(p, mats);
      pose(lm, p, 'build', 0);
      expect(lm.parts.some((x) => x.obj.visible), p.type).toBe(false);
      pose(lm, p, 'build', 1);
      expect(lm.parts.every((x) => x.obj.visible), p.type).toBe(true);
      expect(lm.scaffold?.visible ?? false).toBe(false);
      pose(lm, p, 'idle', 0);
      const standing = bounds(lm.root).max.y;
      pose(lm, p, 'death', 1);
      expect(bounds(lm.root).max.y, p.type).toBeLessThan(0.45 * standing);
      disposeLandmark(lm);
    }
  });

  it('show whose they are, unless the team trim is off', () => {
    for (const p of PRESETS) {
      for (const banner of [true, false]) {
        const lm = buildLandmark({ ...p, banner }, mats);
        expect(meshes(lm.root).some((m) => (m.material as { name: string }).name === 'team'), p.type).toBe(banner);
        disposeLandmark(lm);
      }
    }
  });

  it('random ones cover every type, in colours the dropdowns offer', () => {
    const all = Array.from({ length: 300 }, (_, i) => randomLandmark(i));
    expect(new Set(all.map((p) => p.type)).size).toBe(LANDMARK_TYPES.length);
    for (const p of [...PRESETS, ...all]) {
      expect(WALL_RAMPS).toContain(p.walls);
      expect(TRIM_RAMPS).toContain(p.trim);
      expect(LANDMARK_ROOFS).toContain(p.roofColor);
      expect(LIGHT_RAMPS).toContain(p.light);
    }
  });
});
