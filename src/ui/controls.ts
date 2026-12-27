import type GUI from 'lil-gui';
import type { Controller } from 'lil-gui';
import { CLOTH_RAMPS, CREATURE_SKINS, HIDE_RAMPS, MAGIC_RAMPS, METAL_RAMPS, RAMP_CHOICES, RAMP_LABELS, SKIN_CHOICES, type RampName } from '../render/palette';
import { BACKS, BARDINGS, EARS, HORNS, WINGS, type BeastParams } from '../unit/beast-params';
import { LIGHT_RAMPS, ROOF_RAMPS, ROOFS, STYLES, styleBuilding, TRIM_RAMPS, WALL_RAMPS, type BuildingParams } from '../unit/building-params';
import { LANDMARK_ROOFS, LANDMARK_TYPES, styleLandmark, type LandmarkParams } from '../unit/landmark-params';
import { MOUNT_BARDINGS } from '../unit/mounted';
import { FOLIAGE_RAMPS, OBSTACLE_TYPES, STONE_RAMPS, TIMBER_RAMPS, type ObstacleParams } from '../unit/obstacle-params';
import { ARM_WEAR, ARMORS, BACK_ITEMS, BEARDS, BODIES, CAPES, CHESTS, EAR_STYLES, FACES, GAITS, HAIR_STYLES, HAND_ITEMS, HELMETS, LEG_WEAR, SHOULDERS, TEETH, twoHanded, UNIT_HORNS, UNIT_TAILS, UNIT_WINGS, WAISTS, type HandItem, type UnitParams } from '../unit/params';
import { styleTower, TOWER_ROOFS, TOWER_STYLES, TOWER_TRIMS, TOWER_WALLS, TOWER_WEAPONS, type TowerParams } from '../unit/tower-params';
import { WEAPONS, WOOD_RAMPS, type VehicleParams } from '../unit/vehicle-params';

// --- which folders are closed, remembered across visits (by title, which are all unique)

const CLOSED_KEY = 'ssheet.closedFolders';

function loadClosed(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '{}');
  } catch {
    // storage may be unavailable (private mode) or hold junk
    return {};
  }
}
const closedFolders = loadClosed();

/** Opens or closes a GUI or folder as it was last left. */
export function restoreOpen(folder: GUI, closedByDefault = false): GUI {
  return folder.open(!(closedFolders[folder._title] ?? closedByDefault));
}

/** Opens or closes a GUI as it was last left, and remembers its folders from now on. */
export function rememberOpen(g: GUI): void {
  g.onOpenClose((changed) => {
    closedFolders[changed._title] = changed._closed;
    try {
      localStorage.setItem(CLOSED_KEY, JSON.stringify(closedFolders));
    } catch {
      // not remembered, then
    }
  });
  restoreOpen(g);
}

// --- the procedural units' controls

/** A dropdown's options for these ramps: each shown by its label, set by its name. */
export const rampOptions = (ramps: readonly RampName[]): Record<string, RampName> => Object.fromEntries(ramps.map((r) => [RAMP_LABELS[r], r]));

/**
 * A humanoid's controls in `folder`, calling `onChange` once one has changed; a rider leaves
 * out gait, body, opacity and shadow, which riding fixes.
 */
export function humanoidControllers(u: UnitParams, folder: GUI, onChange: () => void, rider = false): Controller[] {
  const hands: Controller[] = [];
  // a bow or a two-handed weapon takes both hands: picking one empties the other hand, and
  // picking anything for the other hand puts it away. A crossbow takes one.
  const hand = (key: 'rightHand' | 'leftHand', label: string) =>
    folder
      .add(u, key, HAND_ITEMS)
      .name(label)
      .onChange((item: HandItem) => {
        const other = key === 'rightHand' ? 'leftHand' : 'rightHand';
        if (twoHanded(item) || (item !== 'none' && twoHanded(u[other]))) {
          u[other] = 'none';
          hands.forEach((c) => c.updateDisplay());
        }
        onChange();
      });
  // in groups, each thing next to its colour: body, head, hair, outfit, hands, magic
  const before: Controller[] = [
    folder.add(u, 'height', 0.8, 1.25, 0.01),
    folder.add(u, 'bulk', 0.75, 1.45, 0.01),
    folder.add(u, 'headSize', 0.7, 1.5, 0.01).name('head size'),
    folder.add(u, 'torsoLength', 0.75, 1.3, 0.01).name('torso length'),
    folder.add(u, 'shoulderWidth', 0.75, 1.4, 0.01).name('shoulder width'),
    folder.add(u, 'armLength', 0.75, 1.3, 0.01).name('arm length'),
    folder.add(u, 'armThickness', 0.7, 1.5, 0.01).name('arm thickness'),
    folder.add(u, 'legLength', 0.75, 1.3, 0.01).name('leg length'),
    folder.add(u, 'skin', rampOptions([...SKIN_CHOICES, ...CREATURE_SKINS])),
    folder.add(u, 'ears', EAR_STYLES),
    folder.add(u, 'horns', UNIT_HORNS),
    folder.add(u, 'teeth', TEETH),
    folder.add(u, 'face', FACES),
    folder.add(u, 'hairStyle', HAIR_STYLES).name('hair style'),
    folder.add(u, 'beard', BEARDS),
    folder.add(u, 'hair', rampOptions(RAMP_CHOICES)).name('hair color'),
    folder.add(u, 'helmet', HELMETS),
    folder.add(u, 'armor', ARMORS),
    folder.add(u, 'cloth', rampOptions([...CLOTH_RAMPS, 'ghost'])).name('cloth color'),
    folder.add(u, 'metal', rampOptions(METAL_RAMPS)),
    folder.add(u, 'rusty'),
    folder.add(u, 'cape', CAPES),
    folder.add(u, 'capeColor', rampOptions(CLOTH_RAMPS)).name('cape color'),
    folder.add(u, 'shoulders', SHOULDERS),
    folder.add(u, 'chest', CHESTS),
    folder.add(u, 'waist', WAISTS),
    folder.add(u, 'arms', ARM_WEAR),
    folder.add(u, 'legs', LEG_WEAR),
    folder.add(u, 'back', BACK_ITEMS),
    folder.add(u, 'wings', UNIT_WINGS),
    folder.add(u, 'tail', UNIT_TAILS),
  ];
  hands.push(hand('rightHand', 'right hand'), hand('leftHand', 'left hand'));
  const after = [
    folder.add(u, 'magic', rampOptions(MAGIC_RAMPS)).name('magic color'),
    folder.add(u, 'glowEyes').name('glowing eyes'),
    ...(rider
      ? []
      : [
          folder.add(u, 'gait', GAITS),
          folder.add(u, 'body', BODIES),
          folder.add(u, 'opacity', 0.25, 1, 0.25),
          folder.add(u, 'shadow').name('ground shadow'),
        ]),
  ];
  [...before, ...after].forEach((c) => c.onFinishChange(onChange));
  return [...before, ...hands, ...after];
}

/** A beast's controls in `folder`; a mount always wears a seat, so its barding is a saddle or armour. */
export function beastControllers(b: BeastParams, folder: GUI, onChange: () => void, mount = false): Controller[] {
  const controllers = [
    folder.add(b, 'spider'),
    folder.add(b, 'size', 0.6, 1.5, 0.01),
    folder.add(b, 'bulk', 0.7, 1.6, 0.01),
    folder.add(b, 'bodyLength', 0.6, 1.5, 0.01).name('body length'),
    folder.add(b, 'bodyDepth', 0.5, 1.4, 0.01).name('body depth'),
    folder.add(b, 'legLength', 0.4, 1.4, 0.01).name('leg length'),
    folder.add(b, 'sprawl', 0, 1, 0.05),
    folder.add(b, 'neckLength', 0, 1.6, 0.01).name('neck length'),
    folder.add(b, 'headSize', 0.7, 1.5, 0.01).name('head size'),
    folder.add(b, 'snoutLength', 0.4, 2.2, 0.01).name('snout length'),
    folder.add(b, 'beak'),
    folder.add(b, 'tailLength', 0, 1.6, 0.01).name('tail length'),
    folder.add(b, 'tailThickness', 0.3, 1.6, 0.01).name('tail thickness'),
    folder.add(b, 'hide', rampOptions(HIDE_RAMPS)),
    folder.add(b, 'belly', rampOptions(HIDE_RAMPS)),
    folder.add(b, 'ears', EARS),
    folder.add(b, 'horns', HORNS),
    folder.add(b, 'back', BACKS),
    folder.add(b, 'accent', rampOptions(HIDE_RAMPS)).name('mane / spikes'),
    folder.add(b, 'wings', WINGS),
    folder.add(b, 'wingSize', 0.6, 1.4, 0.01).name('wing size'),
    folder.add(b, 'wingColor', rampOptions(HIDE_RAMPS)).name('wing color'),
    folder.add(b, 'flying'),
    folder.add(b, 'barding', mount ? MOUNT_BARDINGS : BARDINGS),
    folder.add(b, 'metal', rampOptions(METAL_RAMPS)),
    folder.add(b, 'rusty'),
    folder.add(b, 'magic', rampOptions(MAGIC_RAMPS)).name('magic color'),
    folder.add(b, 'breath').name('magic breath'),
    folder.add(b, 'glowEyes').name('glowing eyes'),
    folder.add(b, 'opacity', 0.25, 1, 0.25),
    folder.add(b, 'shadow').name('ground shadow'),
  ];
  controllers.forEach((c) => c.onFinishChange(onChange));
  return controllers;
}

export function vehicleControllers(v: VehicleParams, folder: GUI, onChange: () => void): Controller[] {
  const controllers = [
    folder.add(v, 'weapon', WEAPONS),
    folder.add(v, 'flame', rampOptions(MAGIC_RAMPS)).name('flame / flash color'),
    folder.add(v, 'size', 0.6, 1.4, 0.01),
    folder.add(v, 'length', 0.6, 1.4, 0.01),
    folder.add(v, 'width', 0.6, 1.4, 0.01),
    folder.add(v, 'wheels', 1, 3, 1).name('wheels per side'),
    folder.add(v, 'wheelSize', 0.6, 1.5, 0.01).name('wheel size'),
    folder.add(v, 'wood', rampOptions(WOOD_RAMPS)),
    folder.add(v, 'metal', rampOptions(METAL_RAMPS)),
    folder.add(v, 'rusty'),
    folder.add(v, 'roof').name('roof (ram, flamethrower)'),
    folder.add(v, 'banner'),
    folder.add(v, 'cloth', rampOptions(CLOTH_RAMPS)).name('roof / flag color'),
  ];
  controllers.forEach((c) => c.onFinishChange(onChange));
  return controllers;
}

export function buildingControllers(p: BuildingParams, folder: GUI, onChange: () => void): Controller[] {
  // a new style brings its own colours and trimmings, which can then be changed one by one
  const style = folder.add(p, 'style', STYLES);
  style.onFinishChange(() => {
    Object.assign(p, styleBuilding(p, p.style));
    controllers.forEach((c) => c.updateDisplay());
  });
  const controllers = [
    style,
    folder.add(p, 'size', 0.7, 1.3, 0.01),
    folder.add(p, 'blocks', 1, 5, 1),
    folder.add(p, 'floors', 1, 4, 1).name('storeys'),
    folder.add(p, 'walls', rampOptions(WALL_RAMPS)),
    folder.add(p, 'trim', rampOptions(TRIM_RAMPS)),
    folder.add(p, 'roof', ROOFS),
    folder.add(p, 'roofColor', rampOptions(ROOF_RAMPS)).name('roof color'),
    folder.add(p, 'chimneys'),
    folder.add(p, 'windows', 0, 1, 0.05),
    folder.add(p, 'light', rampOptions(LIGHT_RAMPS)).name('light color'),
    folder.add(p, 'banner'),
    folder.add(p, 'spikes'),
    folder.add(p, 'bones').name('skulls & tusks'),
    folder.add(p, 'graves'),
    folder.add(p, 'portico').name('door columns'),
    folder.add(p, 'palisade'),
    folder.add(p, 'vines'),
    folder.add(p, 'pylons').name('crystal pylons'),
    folder.add(p, 'rocks'),
    folder.add(p, 'awnings'),
    folder.add(p, 'dragons').name('dragon heads'),
    folder.add(p, 'snow'),
    folder.add(p, 'lava').name('lava cracks'),
    folder.add(p, 'chunks').name('floating rocks'),
    folder.add(p, 'teamRoof').name('team color on roof'),
  ];
  controllers.forEach((c) => c.onFinishChange(onChange));
  return controllers;
}

export function landmarkControllers(p: LandmarkParams, folder: GUI, onChange: () => void): Controller[] {
  // a new type brings its own colours, which can then be changed one by one
  const type = folder.add(p, 'type', LANDMARK_TYPES).name('landmark');
  type.onFinishChange(() => {
    Object.assign(p, styleLandmark(p, p.type));
    controllers.forEach((c) => c.updateDisplay());
  });
  const controllers = [
    type,
    folder.add(p, 'size', 0.7, 1.2, 0.01),
    folder.add(p, 'height', 0.8, 1.15, 0.01),
    folder.add(p, 'walls', rampOptions(WALL_RAMPS)),
    folder.add(p, 'trim', rampOptions(TRIM_RAMPS)),
    folder.add(p, 'roofColor', rampOptions(LANDMARK_ROOFS)).name('roof / cap / rock'),
    folder.add(p, 'metal', rampOptions(METAL_RAMPS)),
    folder.add(p, 'light', rampOptions(LIGHT_RAMPS)).name('light / magic color'),
    folder.add(p, 'props').name('things around it'),
    folder.add(p, 'banner').name('team flag & trim'),
  ];
  controllers.forEach((c) => c.onFinishChange(onChange));
  return controllers;
}

export function towerControllers(p: TowerParams, folder: GUI, onChange: () => void): Controller[] {
  // a new style brings its own colours, which can then be changed one by one
  const style = folder.add(p, 'style', TOWER_STYLES);
  style.onFinishChange(() => {
    Object.assign(p, styleTower(p, p.style));
    controllers.forEach((c) => c.updateDisplay());
  });
  const controllers = [
    style,
    folder.add(p, 'weapon', TOWER_WEAPONS),
    folder.add(p, 'size', 0.7, 1.3, 0.01),
    folder.add(p, 'height', 0.6, 1.3, 0.01),
    folder.add(p, 'width', 0.8, 1.3, 0.01),
    folder.add(p, 'fixedBase').name('only the top turns'),
    folder.add(p, 'walls', rampOptions(TOWER_WALLS)),
    folder.add(p, 'trim', rampOptions(TOWER_TRIMS)),
    folder.add(p, 'roof').name('roof (cabin & lookout)'),
    folder.add(p, 'roofColor', rampOptions(TOWER_ROOFS)).name('roof color'),
    folder.add(p, 'metal', rampOptions(METAL_RAMPS)),
    folder.add(p, 'light', rampOptions(LIGHT_RAMPS)).name('light / magic color'),
    folder.add(p, 'banner').name('flag & banners'),
    folder.add(p, 'stakes'),
  ];
  controllers.forEach((c) => c.onFinishChange(onChange));
  return controllers;
}

export function obstacleControllers(p: ObstacleParams, folder: GUI, onChange: () => void): Controller[] {
  const controllers = [
    folder.add(p, 'type', OBSTACLE_TYPES).name('object'),
    folder.add(p, 'size', 0.6, 1.4, 0.01),
    folder.add(p, 'stone', rampOptions(STONE_RAMPS)),
    folder.add(p, 'wood', rampOptions(TIMBER_RAMPS)),
    folder.add(p, 'foliage', rampOptions(FOLIAGE_RAMPS)).name('leaves / hay / moss'),
    folder.add(p, 'metal', rampOptions(METAL_RAMPS)),
    folder.add(p, 'glow', rampOptions(MAGIC_RAMPS)).name('fire / rune color'),
    folder.add(p, 'runes').name('glowing runes'),
    folder.add(p, 'moss'),
    folder.add(p, 'team').name('team trim'),
  ];
  controllers.forEach((c) => c.onFinishChange(onChange));
  return controllers;
}

/** The preset among `presets` that `params` were made from, if they haven't been changed since. */
export function presetOf(params: object, presets: Record<string, object>): string | undefined {
  const { seed: _, ...p } = params as { seed: number };
  return Object.keys(presets).find((name) => {
    const { seed: __, ...q } = presets[name] as { seed: number };
    return JSON.stringify(p) === JSON.stringify(q);
  });
}
