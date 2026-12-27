import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { towerAnimations } from '../src/anim/tower-anims';
import { MaterialLibrary } from '../src/render/materials';
import { KIND_DEFS } from '../src/subjects';
import { applyTowerPose, buildTower, disposeTower, type Tower } from '../src/unit/tower';
import { randomTower, styleTower, TOWER_PRESETS, TOWER_STYLES, TOWER_WEAPONS, type TowerParams } from '../src/unit/tower-params';

const mats = new MaterialLibrary();
const anims = towerAnimations();
const TIMES = [0, 0.25, 0.5, 0.75, 1];

function posed<T>(p: TowerParams, name: string, t: number, check: (tw: Tower) => T, yaw = 0): T {
  const tw = buildTower(p, mats);
  tw.root.rotation.y = yaw;
  applyTowerPose(tw, anims.find((a) => a.name === name)!.pose(t, p, 0));
  tw.root.updateMatrixWorld(true);
  try {
    return check(tw);
  } finally {
    disposeTower(tw);
  }
}

function bounds(root: Object3D): Box3 {
  const box = new Box3();
  const visit = (o: Object3D) => {
    if (!o.visible) return;
    if (o instanceof Mesh) box.expandByObject(o, true);
    o.children.forEach(visit);
  };
  visit(root);
  return box;
}

const EVERY: TowerParams[] = TOWER_STYLES.flatMap((style) => TOWER_WEAPONS.map((weapon) => ({ ...styleTower(TOWER_PRESETS.guardTower, style), weapon, stakes: true })));
const ALL = [...Object.values(TOWER_PRESETS), ...EVERY, ...Array.from({ length: 20 }, (_, i) => randomTower(i * 7919 + 3))];

describe('towers', () => {
  it('stands on the ground and fits a 128 px frame at 14 px per unit, from any side', () => {
    const [up, down, side] = [100 / 14, 28 / 14, 64 / 14];
    const [c, s] = [Math.cos((35 * Math.PI) / 180), Math.sin((35 * Math.PI) / 180)];
    for (const p of ALL) {
      // built once and posed through every row, as the app does
      const tw = buildTower(p, mats);
      for (const a of anims) {
        for (const t of TIMES) {
          applyTowerPose(tw, a.pose(t, p, 0));
          tw.root.updateMatrixWorld(true);
          let [hi, lo, far, under] = [-Infinity, -Infinity, 0, Infinity];
          const visit = (o: Object3D) => {
            if (!o.visible) return;
            if (o instanceof Mesh) {
              const box = new Box3().expandByObject(o);
              const r = Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z));
              hi = Math.max(hi, box.max.y * c + r * s);
              lo = Math.max(lo, r * s - box.min.y * c);
              far = Math.max(far, r);
              under = Math.min(under, box.min.y);
            }
            o.children.forEach(visit);
          };
          visit(tw.root);
          const at = `${p.style} ${p.weapon} (seed ${p.seed}) ${a.name} at ${t}`;
          expect(hi, at).toBeLessThan(up);
          expect(lo, at).toBeLessThan(down);
          expect(far, at).toBeLessThan(side);
          expect(under, at).toBeGreaterThan(-0.12);
        }
      }
      disposeTower(tw);
    }
  });

  it('turns only the top to aim, unless all of it is to turn', () => {
    const turned = (fixedBase: boolean) =>
      posed({ ...TOWER_PRESETS.cannonTower, fixedBase }, 'idle', 0, (tw) => [tw.base, tw.turret].map((o) => Math.round((Math.atan2(o.matrixWorld.elements[8], o.matrixWorld.elements[10]) * 180) / Math.PI)), Math.PI / 2);
    expect(turned(true)).toEqual([0, 90]);
    expect(turned(false)).toEqual([90, 90]);
  });

  it('is the same left and right, so mirrored sprites have the same tower', () => {
    for (const p of EVERY) {
      posed(p, 'idle', 0, (tw) => {
        if (tw.flag) tw.flag.visible = false;
        const box = bounds(tw.base);
        expect(box.max.x, `${p.style} ${p.weapon}`).toBeCloseTo(-box.min.x, 1);
      });
    }
  });

  it('shoots by its weapon; one that only keeps watch has no attack', () => {
    const shots = TOWER_WEAPONS.map((weapon) => {
      const s = KIND_DEFS.tower.build({ ...TOWER_PRESETS.guardTower, weapon }, mats);
      const attacks = s.rows(Object.fromEntries(anims.map((a) => [a.name, 2])) as never).rows.some((r) => r.name === 'attack');
      const shot = s.playground()?.attack ?? null;
      s.dispose();
      expect(attacks).toBe(shot !== null);
      return shot;
    });
    expect(shots).toEqual([null, 'arrow', 'javelin', 'cannonball', 'bolt', 'fireball']);
  });

  it('keeps its archers out of sight: the arrow starts inside the cabin and flies clear of it', () => {
    for (const style of TOWER_STYLES) {
      const p = { ...styleTower(TOWER_PRESETS.guardTower, style), banner: false };
      const reach = (t: number) =>
        posed(p, 'attack', t, (tw) => {
          const shot = tw.rig!.shot;
          return shot.visible ? [bounds(shot).max.z, bounds(tw.platform.getObjectByName('cabin')!).max.z] : null;
        });
      expect(reach(0), style).toBeNull();
      const [inside, wall] = reach(0.36)!;
      expect(inside, style).toBeLessThan(wall);
      const [out, edge] = reach(0.69)!;
      expect(out, style).toBeGreaterThan(edge);
    }
  });

  it('arms itself once built, and comes down into rubble', () => {
    for (const p of Object.values(TOWER_PRESETS)) {
      expect(posed(p, 'build', 0, (tw) => tw.shaft.visible || tw.turret.visible)).toBe(false);
      expect(posed(p, 'build', 0.9, (tw) => [tw.platform.visible, tw.turret.visible, tw.scaffold.visible])).toEqual([true, false, true]);
      expect(posed(p, 'build', 1, (tw) => [tw.turret.visible, tw.scaffold.visible])).toEqual([true, false]);
      const standing = posed(p, 'idle', 0, (tw) => bounds(tw.root).max.y);
      expect(posed(p, 'death', 1, (tw) => bounds(tw.root).max.y)).toBeLessThan(0.4 * standing);
    }
  });

  it('random towers cover every style and weapon', () => {
    const all = Array.from({ length: 200 }, (_, i) => randomTower(i));
    expect(new Set(all.map((p) => p.style)).size).toBe(TOWER_STYLES.length);
    expect(new Set(all.map((p) => p.weapon)).size).toBe(TOWER_WEAPONS.length);
  });
});
