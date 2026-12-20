import { Box3, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { obstacleAnimations } from '../src/anim/obstacle-anims';
import { MaterialLibrary } from '../src/render/materials';
import { applyObstaclePose, buildObstacle, disposeObstacle, type Obstacle } from '../src/unit/obstacle';
import { OBSTACLE_PRESETS, OBSTACLE_TYPES, randomObstacle, type ObstacleParams } from '../src/unit/obstacle-params';

const mats = new MaterialLibrary();
const anims = obstacleAnimations();
const anim = (name: string) => anims.find((a) => a.name === name)!;
const TIMES = [0, 0.25, 0.5, 0.75, 1];

function posed<T>(p: ObstacleParams, name: string, t: number, check: (o: Obstacle) => T): T {
  const o = buildObstacle(p, mats);
  applyObstaclePose(o, anim(name).pose(t, p, 0));
  o.root.updateMatrixWorld(true);
  try {
    return check(o);
  } finally {
    disposeObstacle(o);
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

const ALL: ObstacleParams[] = OBSTACLE_TYPES.flatMap((type) => [
  { ...OBSTACLE_PRESETS[type], runes: true, moss: true, team: true },
  ...[1, 2, 3].map((seed) => ({ ...OBSTACLE_PRESETS[type], seed })),
]);

describe('obstacles', () => {
  it('has a preset for every type', () => {
    for (const type of OBSTACLE_TYPES) expect(OBSTACLE_PRESETS[type].type).toBe(type);
  });

  it('random obstacles cover the types', () => {
    const types = new Set(Array.from({ length: 200 }, (_, i) => randomObstacle(i).type));
    expect(types.size).toBe(OBSTACLE_TYPES.length);
  });

  for (const p of ALL) {
    it(`${p.type} (seed ${p.seed}) stands on the ground and fits a 96 px frame`, () => {
      for (const a of anims) {
        for (const t of TIMES) {
          posed(p, a.name, t, (o) => {
            const box = bounds(o.root);
            expect(box.min.y, `${a.name} at ${t}`).toBeGreaterThan(-0.06);
            expect(box.max.y, `${a.name} at ${t}`).toBeLessThan(Math.round(96 * 0.78) / 14);
            // a felled tree lies along the ground: it needs a bigger frame to die in
            if (a.name === 'death' && ['tree', 'pine', 'deadTree'].includes(p.type)) return;
            const reach = Math.max(...[box.min.x, box.max.x, box.min.z, box.max.z].map(Math.abs));
            expect(reach, `${a.name} at ${t}`).toBeLessThan(96 / 14 / 2);
          });
        }
      }
    });
  }

  it('wrecked pieces come to rest on the ground', () => {
    for (const p of ALL) {
      posed(p, 'death', 1, (o) => {
        for (const pc of o.pieces) expect(Math.abs(bounds(pc.obj).min.y), `${p.type}`).toBeLessThan(0.02);
      });
    }
  });

  it('fires burn in idle and go out when wrecked', () => {
    const p = OBSTACLE_PRESETS.campfire;
    expect(posed(p, 'idle', 0, (o) => o.fires.every((f) => f.group.visible))).toBe(true);
    expect(posed(p, 'death', 1, (o) => o.fires.some((f) => f.group.visible))).toBe(false);
    const height = (name: string, t: number) => posed(p, name, t, (o) => bounds(o.fires[0].group).max.y);
    expect(new Set([0, 0.25, 0.5].map((t) => height('idle', t).toFixed(3))).size).toBeGreaterThan(1);
  });

  it('runes are lit only when asked for, and go dark when wrecked', () => {
    expect(posed({ ...OBSTACLE_PRESETS.obelisk, runes: false }, 'idle', 0, (o) => o.runes.length)).toBe(0);
    expect(posed(OBSTACLE_PRESETS.obelisk, 'work', 0, (o) => o.runes.every((r) => r.visible))).toBe(true);
    expect(posed(OBSTACLE_PRESETS.obelisk, 'death', 1, (o) => o.runes.some((r) => r.visible))).toBe(false);
  });

  it('a tree fells onto its side, leaving a stump', () => {
    const p = OBSTACLE_PRESETS.tree;
    const standing = posed(p, 'idle', 0, (o) => bounds(o.root).max.y);
    const felled = posed(p, 'death', 1, (o) => bounds(o.root).max.y);
    expect(standing).toBeGreaterThan(3.5);
    expect(felled).toBeLessThan(standing * 0.75);
  });

  it('loops seamlessly', () => {
    for (const name of ['idle', 'work']) {
      const [a, b] = [anim(name).pose(0, ALL[0], 0), anim(name).pose(1, ALL[0], 0)];
      expect(b.sway).toBeCloseTo(a.sway);
      expect(b.fire.scale).toBeCloseTo(a.fire.scale);
    }
  });
});
