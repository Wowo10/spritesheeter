import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { MaterialLibrary } from '../src/render/materials';
import { buildHumanoid, disposeHumanoid } from '../src/unit/humanoid';
import { ARM_WEAR, BACK_ITEMS, BEARDS, BODIES, CHESTS, EAR_STYLES, FACES, FACES_OVER, HAIR_STYLES, HAND_ITEMS, handItems, HELMETS, LEG_WEAR, PRESETS, SHOULDERS, TEETH, UNIT_HORNS, UNIT_TAILS, UNIT_WINGS, WAISTS, type Hand, type HandItem, type UnitParams } from '../src/unit/params';
import { humanoidAnimations } from '../src/anim/humanoid-anims';
import { applyPose } from '../src/unit/humanoid';

const mats = new MaterialLibrary();

function meshesIn(o: Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if (c instanceof Mesh) n++;
  });
  return n;
}

describe('every hand item', () => {
  const emptyHand = (() => {
    const u = buildHumanoid({ ...PRESETS.worker, rightHand: 'none', leftHand: 'none' }, mats);
    const n = meshesIn(u.joints.handR);
    disposeHumanoid(u);
    return n;
  })();

  for (const hand of ['R', 'L'] as Hand[]) {
    for (const item of HAND_ITEMS.filter((i) => i !== 'none')) {
      it(`${item} builds in the ${hand} hand`, () => {
        const p = {
          ...PRESETS.worker,
          rightHand: (hand === 'R' ? item : 'none') as HandItem,
          leftHand: (hand === 'L' ? item : 'none') as HandItem,
        };
        expect(handItems(p)[hand]).toBe(item);
        const u = buildHumanoid(p, mats);
        expect(meshesIn(u.joints[`hand${hand}`])).toBeGreaterThan(emptyHand);
        disposeHumanoid(u);
      });
    }
  }
});

describe('cape', () => {
  it('adds cloth to the cape joints only when worn', () => {
    const without = buildHumanoid({ ...PRESETS.knight, cape: 'none' }, mats);
    expect(meshesIn(without.joints.cape)).toBe(0);
    disposeHumanoid(without);
    for (const cape of ['long', 'broad'] as const) {
      const u = buildHumanoid({ ...PRESETS.knight, cape }, mats);
      expect(meshesIn(u.joints.capeTip)).toBeGreaterThan(0);
      expect(meshesIn(u.joints.cape)).toBeGreaterThan(meshesIn(u.joints.capeTip));
      disposeHumanoid(u);
    }
  });

  it('broad is wider than long', () => {
    const width = (cape: 'long' | 'broad') => {
      const u = buildHumanoid({ ...PRESETS.knight, cape }, mats);
      u.root.updateMatrixWorld(true);
      const box = new Box3().setFromObject(u.joints.capeTip);
      disposeHumanoid(u);
      return box.max.x - box.min.x;
    };
    expect(width('broad')).toBeGreaterThan(width('long') * 1.3);
  });
});

describe('robe', () => {
  it('adds a skirt on the hips and sleeves on the forearms', () => {
    const count = (armor: 'none' | 'robe', joint: 'hips' | 'elbowL') => {
      const u = buildHumanoid({ ...PRESETS.priest, armor }, mats);
      const n = meshesIn(u.joints[joint]);
      disposeHumanoid(u);
      return n;
    };
    for (const joint of ['hips', 'elbowL'] as const) expect(count('robe', joint)).toBeGreaterThan(count('none', joint));
  });

  it('leaves the skirt off a ghost, whose body already trails away', () => {
    const u = buildHumanoid({ ...PRESETS.ghost, armor: 'robe' }, mats);
    const plain = buildHumanoid({ ...PRESETS.ghost, armor: 'none' }, mats);
    // only what hangs on the hips themselves; the rest of the body (sleeves included) is below them
    const own = (o: Object3D) => o.children.filter((c) => c instanceof Mesh).length;
    expect(own(u.joints.hips)).toBe(own(plain.joints.hips));
    disposeHumanoid(u);
    disposeHumanoid(plain);
  });
});

describe('face', () => {
  const count = (p: Partial<UnitParams>) => {
    const u = buildHumanoid({ ...PRESETS.pirate, ...p }, mats);
    const n = meshesIn(u.joints.head);
    disposeHumanoid(u);
    return n;
  };
  const faces = FACES.filter((f) => f !== 'none');

  it('every face adds to a bare head', () => {
    for (const face of faces) expect(count({ helmet: 'none', beard: 'none', face }), face).toBeGreaterThan(count({ helmet: 'none', beard: 'none', face: 'none' }));
  });

  it('an eyepatch, a third eye and a glowing visor add to the head under every helmet', () => {
    for (const helmet of HELMETS) {
      for (const face of FACES_OVER) {
        expect(count({ helmet, face }), `${face} ${helmet}`).toBeGreaterThan(count({ helmet, face: 'none' }));
      }
    }
  });

  it('a full helm or mask hides the rest', () => {
    for (const helmet of ['full', 'bascinet'] as const) {
      for (const face of faces.filter((f) => !FACES_OVER.includes(f))) {
        expect(count({ helmet, face }), `${face} ${helmet}`).toBe(count({ helmet, face: 'none' }));
      }
    }
  });

  it('a hood hides the earrings', () => {
    expect(count({ helmet: 'hood', face: 'earrings' })).toBe(count({ helmet: 'hood', face: 'none' }));
  });

  it("a bandit's cloth hides the moustache and tusks, but a long beard hangs out below it", () => {
    const bandit = count({ helmet: 'none', face: 'bandit', beard: 'none', teeth: 'none' });
    expect(count({ helmet: 'none', face: 'bandit', beard: 'moustache', teeth: 'none' })).toBe(bandit);
    expect(count({ helmet: 'none', face: 'bandit', beard: 'none', teeth: 'tusks' })).toBe(bandit);
    expect(count({ helmet: 'none', face: 'bandit', beard: 'long', teeth: 'none' })).toBeGreaterThan(bandit);
  });
});

describe('facial features', () => {
  const count = (p: Partial<UnitParams>) => {
    const u = buildHumanoid({ ...PRESETS.brute, beard: 'none', teeth: 'none', ears: 'plain', ...p }, mats);
    const n = meshesIn(u.joints.head);
    disposeHumanoid(u);
    return n;
  };

  it('every beard, teeth and ears adds to a bare head', () => {
    const bare = count({});
    for (const beard of BEARDS.filter((b) => b !== 'none')) expect(count({ beard }), beard).toBeGreaterThan(bare);
    for (const teeth of TEETH.filter((t) => t !== 'none')) expect(count({ teeth }), teeth).toBeGreaterThan(bare);
    for (const ears of EAR_STYLES.filter((e) => e !== 'plain')) expect(count({ ears }), ears).toBeGreaterThan(bare);
  });

  it('they all go together, with an eyepatch too', () => {
    const one = count({ beard: 'full' }) + count({ teeth: 'tusks' }) + count({ ears: 'long' }) + count({ face: 'eyepatch' });
    expect(count({ beard: 'full', teeth: 'tusks', ears: 'long', face: 'eyepatch' })).toBe(one - 3 * count({}));
  });

  it('a full helm or mask hides the face, but a beard still hangs out below it', () => {
    for (const helmet of ['full', 'bascinet'] as const) {
      expect(count({ helmet, beard: 'moustache' }), helmet).toBe(count({ helmet }));
      expect(count({ helmet, teeth: 'tusks' }), helmet).toBe(count({ helmet }));
      expect(count({ helmet, beard: 'long' }), helmet).toBeGreaterThan(count({ helmet }));
    }
  });

  it('a hood hides the ears', () => {
    expect(count({ helmet: 'hood', ears: 'long' })).toBe(count({ helmet: 'hood' }));
  });
});

describe('hair styles', () => {
  const headMeshes = (p: UnitParams) => {
    const u = buildHumanoid(p, mats);
    const n = meshesIn(u.joints.head);
    disposeHumanoid(u);
    return n;
  };

  for (const hairStyle of HAIR_STYLES) {
    it(`${hairStyle} builds bare-headed and under every helmet`, () => {
      for (const helmet of HELMETS) expect(() => headMeshes({ ...PRESETS.worker, helmet, hairStyle })).not.toThrow();
    });
  }

  it('every helmet puts something on a bald head', () => {
    const bare = headMeshes({ ...PRESETS.worker, helmet: 'none', hairStyle: 'bald' });
    for (const helmet of HELMETS.filter((h) => h !== 'none')) {
      expect(headMeshes({ ...PRESETS.worker, helmet, hairStyle: 'bald' }), helmet).toBeGreaterThan(bare);
    }
  });

  it('bald adds nothing; full helms and hoods hide every style', () => {
    const bald = headMeshes({ ...PRESETS.worker, helmet: 'none', hairStyle: 'bald' });
    for (const hairStyle of HAIR_STYLES.filter((h) => h !== 'bald')) {
      expect(headMeshes({ ...PRESETS.worker, helmet: 'none', hairStyle })).toBeGreaterThan(bald);
      for (const helmet of ['full', 'hood'] as const) {
        expect(headMeshes({ ...PRESETS.worker, helmet, hairStyle })).toBe(headMeshes({ ...PRESETS.worker, helmet, hairStyle: 'bald' }));
      }
    }
  });
});

describe('the second wardrobe', () => {
  const meshes = (p: Partial<UnitParams>) => {
    const u = buildHumanoid({ ...PRESETS.worker, ...p }, mats);
    const n = meshesIn(u.root);
    disposeHumanoid(u);
    return n;
  };
  const slots = { horns: UNIT_HORNS, back: BACK_ITEMS, wings: UNIT_WINGS, shoulders: SHOULDERS, chest: CHESTS, waist: WAISTS, arms: ARM_WEAR, tail: UNIT_TAILS } as const;

  for (const [slot, values] of Object.entries(slots)) {
    it(`every ${slot} adds to the unit`, () => {
      const bare = meshes({ helmet: 'none' });
      for (const v of values.filter((v) => v !== 'none')) expect(meshes({ helmet: 'none', [slot]: v }), v).toBeGreaterThan(bare);
    });
  }

  it('every legwear builds, and a peg leg has no foot', () => {
    for (const legs of LEG_WEAR) expect(() => meshes({ legs })).not.toThrow();
    expect(meshes({ legs: 'pegLeg' })).toBeLessThan(meshes({ legs: 'none' }) + 2);
  });

  it('a closed helm hides the horns', () => {
    expect(meshes({ helmet: 'full', horns: 'demon' })).toBe(meshes({ helmet: 'full' }));
  });

  it('a bow brings one quiver, not two', () => {
    expect(meshes({ rightHand: 'none', leftHand: 'bow', back: 'quiver' })).toBe(meshes({ rightHand: 'none', leftHand: 'bow' }));
  });
});

describe('bodies', () => {
  const anims = humanoidAnimations();
  /** The lowest point of what's drawn, over every frame of an animation. */
  const lowest = (body: UnitParams['body'], name: string) => {
    const p = { ...PRESETS.swordsman, rightHand: 'none' as const, leftHand: 'none' as const, body };
    const u = buildHumanoid(p, mats);
    const a = anims.find((x) => x.name === name)!;
    let min = Infinity;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      applyPose(u, a.pose(t, p, u.hipHeight));
      u.root.updateMatrixWorld(true);
      const box = new Box3();
      const visit = (o: Object3D) => {
        if (!o.visible || o.name === 'shadow') return;
        if (o instanceof Mesh) box.expandByObject(o);
        o.children.forEach(visit);
      };
      visit(u.root);
      min = Math.min(min, box.min.y);
    }
    disposeHumanoid(u);
    return min;
  };

  for (const body of BODIES.filter((b) => b !== 'normal' && b !== 'ghost')) {
    it(`${body} stands no lower than an ordinary body, and its poses stay finite`, () => {
      for (const a of anims) {
        const min = lowest(body, a.name);
        expect(Number.isFinite(min), a.name).toBe(true);
        if (['idle', 'walk', 'attack'].includes(a.name)) expect(min, a.name).toBeGreaterThan(lowest('normal', a.name) - 0.02);
      }
    });
  }

  it('four arms move with the first pair', () => {
    const p = { ...PRESETS.swordsman, body: 'fourArms' as const };
    const u = buildHumanoid(p, mats);
    expect(u.extraArms.length).toBe(6);
    applyPose(u, humanoidAnimations().find((a) => a.name === 'attack')!.pose(0.5, p, u.hipHeight));
    expect(u.extraArms[1].dst.rotation.x).toBeCloseTo(u.joints.elbowL.rotation.x);
    disposeHumanoid(u);
  });
});

describe('broad cape', () => {
  it('is smooth cloth whose triangles all face the way their normals point', () => {
    const u = buildHumanoid({ ...PRESETS.mage, cape: 'broad' }, mats);
    for (const joint of [u.joints.cape, u.joints.capeTip]) {
      const sheet = joint.children.find((c) => c instanceof Mesh) as Mesh;
      const pos = sheet.geometry.getAttribute('position');
      const normal = sheet.geometry.getAttribute('normal');
      const index = sheet.geometry.getIndex()!;
      const at = (i: number) => new Vector3().fromBufferAttribute(pos, index.getX(i));
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
        const face = b.sub(a).cross(c.sub(a)).normalize();
        for (const k of [0, 1, 2]) {
          expect(face.dot(new Vector3().fromBufferAttribute(normal, index.getX(i + k)))).toBeGreaterThan(0.95);
        }
      }
    }
    disposeHumanoid(u);
  });
});
