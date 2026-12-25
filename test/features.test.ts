import { describe, expect, it } from 'vitest';
import { featureContinuity, featuresToRgba, frameFeatures, MISSING_RGB, priorityToRgba, rowStats, runnerUpToRgba, SHOWN_RGB, WHY_RGB } from '../src/render/diagnostics';
import { featureMaterials, MIN_CONTRAST, rampContrast, Why } from '../src/render/features';
import { MaterialLibrary } from '../src/render/materials';
import { PALETTE, paletteIndex, rampIndex, type RampName } from '../src/render/palette';
import { coverageMask, FEATURE_ALPHA as MARK, NO_RAMP, sampleFrame, shadePixels, type FrameSamples, type Materials, type PostprocessSettings } from '../src/render/postprocess';
import { randomPass, STEP as PASS_STEP } from './passes';

const SS = 8;
const STEP = 4;
const [SKIN, DARK, STEEL, CLOTH, RUST] = (['skin', 'dark', 'steel', 'team', 'rust'] as RampName[]).map(rampIndex);

interface Rect {
  ramp: number;
  /** In output pixels: left, top, width, height. */
  at: [number, number, number, number];
  light?: number;
  /** 0-255, 255 nearest. */
  depth?: number;
  feature?: boolean;
}

/** A square frame of rectangles, later ones over earlier ones, sampled as the renderer would. */
function scene(size: number, rects: Rect[]): FrameSamples {
  const n = size * SS;
  const buf = new Uint8Array(n * n * 4);
  for (const { ramp, at: [x0, y0, w, h], light = 0.7, depth = 128, feature = false } of rects) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [px, py] = [(x + 0.5) / SS, (y + 0.5) / SS];
        if (px < x0 || px >= x0 + w || py < y0 || py >= y0 + h) continue;
        buf.set([(ramp + 1) * STEP, Math.round(light * 255), depth, feature ? MARK : 255], ((n - 1 - y) * n + x) * 4);
      }
    }
  }
  return sampleFrame(buf, size, size, SS, STEP);
}

const settings: PostprocessSettings = { coverage: 0.3, thresholds: [0.4, 0.62, 0.86], outline: 'none' };
/** Which pixels show a ramp, as [x, y]. */
function where(f: FrameSamples, ramp: number, materials: Materials): number[][] {
  const { data } = shadePixels(f, { ...settings, materials });
  return [...data].flatMap((v, i) => (v && Math.floor((v - 1) / 4) === ramp ? [[i % f.width, Math.floor(i / f.width)]] : []));
}
const OFFSETS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k / 8);
const face: Rect = { ramp: SKIN, at: [1, 1, 8, 8] };

describe('sampleFrame: runners-up', () => {
  it('keeps the three ramps with the most samples, each with its count, light and depth', () => {
    const f = scene(1, [
      { ramp: SKIN, at: [0, 0, 1, 1], light: 0.8, depth: 100 },
      { ramp: STEEL, at: [0, 0, 1, 0.375], light: 0.4, depth: 200 },
      { ramp: DARK, at: [0, 0.375, 1, 0.125], light: 0.2, depth: 50 },
    ]);
    const layers = [f, ...f.runners].map((l) => [l.ramp[0], l.count[0], l.light[0], l.depth[0]]);
    expect(layers).toEqual([
      [SKIN, 32, 32 * 204, 100],
      [STEEL, 24, 24 * 102, 200],
      [DARK, 8, 8 * 51, 50],
    ]);
  });

  it('drops the fourth, and leaves layers empty where there are fewer', () => {
    const f = scene(2, [CLOTH, SKIN, STEEL, DARK].map((ramp, k) => ({ ramp, at: [0, 0, 1, [1, 0.5, 0.25, 0.125][k]] })));
    // cloth 32, skin 16; steel and dark tie at 8, and the bottom one (steel) is seen first
    expect([f, ...f.runners].map((l) => l.ramp[0])).toEqual([CLOTH, SKIN, STEEL]);
    expect(f.runners.map((l) => l.ramp[1])).toEqual([NO_RAMP, NO_RAMP]);
  });

  it('never counts more than what is covered, largest first, on noisy frames', () => {
    const f = sampleFrame(randomPass(16, 8, 4), 16, 16, 8, PASS_STEP);
    for (let i = 0; i < 256; i++) {
      const c = [f, ...f.runners].map((l) => l.count[i]);
      expect(c[0] + c[1] + c[2]).toBeLessThanOrEqual(f.covered[i]);
      expect(c[0] >= c[1] && c[1] >= c[2]).toBe(true);
    }
  });

  it('gathers marked samples apart from the rest of their ramp', () => {
    const f = scene(1, [{ ramp: DARK, at: [0, 0, 1, 1] }, { ramp: DARK, at: [0, 0, 0.5, 0.5], feature: true }]);
    expect([f.count[0], f.feature.ramp[0], f.feature.count[0]]).toEqual([64, DARK, 16]);
  });
});

describe('materials: classic', () => {
  it('is what absent means, whatever is marked or behind', () => {
    const f = scene(10, [face, { ramp: DARK, at: [3.5, 3.5, 1, 1], feature: true }]);
    expect(shadePixels(f, { ...settings, materials: 'classic' }).data).toEqual(shadePixels(f, settings).data);
    expect(where(f, DARK, 'classic')).toEqual([]);
  });
});

describe('materials: features', () => {
  it('draws a thin strap over a body one pixel wide wherever it falls', () => {
    for (const off of OFFSETS) {
      const f = scene(10, [{ ramp: CLOTH, at: [1, 1, 8, 8] }, { ramp: STEEL, at: [4 + off, 1, 0.625, 8], depth: 130 }]);
      const px = where(f, STEEL, 'features');
      expect(px.length, `offset ${off}`).toBe(8);
      expect(new Set(px.map(([, y]) => y)).size).toBe(8);
    }
    // where the classic vote loses it at some
    expect(OFFSETS.some((off) => !where(scene(10, [{ ramp: CLOTH, at: [1, 1, 8, 8] }, { ramp: STEEL, at: [4 + off, 1, 0.625, 8] }]), STEEL, 'classic').length)).toBe(true);
  });

  it('does not widen a part the vote already shows, or move the edge between two big ones', () => {
    for (const off of OFFSETS) {
      const wide = scene(12, [{ ramp: CLOTH, at: [1, 1, 10, 10] }, { ramp: STEEL, at: [4 + off, 1, 3, 10] }]);
      expect(where(wide, STEEL, 'footprint')).toEqual(where(wide, STEEL, 'classic'));
      const line = scene(12, [{ ramp: CLOTH, at: [1, 1, 10, 10] }, { ramp: STEEL, at: [4 + off, 1, 1, 10] }]);
      // half on each side of a pixel boundary, the vote may draw both; never more than it did, never none
      const rows = (m: Materials) => where(line, STEEL, m).length;
      expect(rows('footprint')).toBeLessThanOrEqual(Math.max(10, rows('classic')));
      expect(rows('footprint')).toBeGreaterThanOrEqual(10);
    }
  });

  it('leaves what is behind the winner behind it', () => {
    const strip = (depth: number) => scene(10, [{ ramp: CLOTH, at: [1, 1, 8, 8] }, { ramp: STEEL, at: [4.7, 1, 0.625, 8], depth }]);
    expect(where(strip(135), STEEL, 'footprint').length).toBe(8);
    expect(where(strip(120), STEEL, 'footprint')).toEqual([]);
  });

  it('passes over ramps that barely differ, and rust on metal', () => {
    const over = (under: number, ramp: number) => where(scene(10, [{ ramp: under, at: [1, 1, 8, 8] }, { ramp, at: [4.7, 1, 0.625, 8] }]), ramp, 'footprint').length;
    const [silver] = [rampIndex('silver')];
    expect(rampContrast(STEEL, silver)).toBeLessThan(MIN_CONTRAST);
    expect(over(STEEL, silver)).toBe(0);
    expect(over(STEEL, RUST)).toBe(0);
    expect(over(CLOTH, STEEL)).toBe(8);
  });

  it('adds no lone pixels: a speck of another ramp stays lost', () => {
    const f = scene(10, [face, { ramp: STEEL, at: [4.6, 4.6, 0.6, 0.6] }]);
    expect(where(f, STEEL, 'footprint')).toEqual([]);
    for (const seed of [1, 2, 3, 4]) {
      const g = sampleFrame(randomPass(16, 8, seed), 16, 16, 8, PASS_STEP);
      const opaque = coverageMask(g, settings);
      const out = featureMaterials(g, opaque, true);
      out.why.forEach((why, i) => {
        if (why === Why.Most) return;
        const [x, y] = [i % 16, i >> 4];
        const near = [-17, -16, -15, -1, 1, 15, 16, 17].filter((d) => Math.abs(((i + d) % 16) - x) <= 1 && Math.abs(((i + d) >> 4) - y) <= 1);
        expect(near.some((d) => opaque[i + d] && out.ramp[i + d] === out.ramp[i])).toBe(true);
      });
    }
  });

  it('counts an essential detail for more, but not for everything', () => {
    // 0.75 x 0.75 px, up to 3 px of 4 in one block and at least a third of one
    const eye = (x: number, y: number, size: number) => scene(10, [face, { ramp: DARK, at: [x, y, size, size], feature: true }]);
    expect(where(eye(4.125, 4.125, 0.625), DARK, 'classic')).toEqual([]);
    expect(where(eye(4.125, 4.125, 0.625), DARK, 'features')).toEqual([[4, 4]]);
    // split evenly over 4 pixels, under a quarter of each
    expect(where(eye(4.75, 4.75, 0.5), DARK, 'features')).toEqual([]);
  });

  it('lights a pixel from the material that took it alone', () => {
    const f = scene(10, [{ ...face, light: 0.95 }, { ramp: DARK, at: [4.125, 4.125, 0.625, 0.625], light: 0.1, feature: true }]);
    expect(shadePixels(f, { ...settings, materials: 'features' }).data[44]).toBe(paletteIndex(DARK, 0));
  });
});

describe('materials: footprint', () => {
  it('shows a pair of eyes at every sub-pixel offset, one pixel each', () => {
    for (const ox of OFFSETS) {
      for (const oy of OFFSETS) {
        const f = scene(12, [{ ramp: SKIN, at: [1, 1, 10, 10] }, ...[3, 6].map((x) => ({ ramp: DARK, at: [x + ox, 4 + oy, 0.625, 0.625] as Rect['at'], feature: true }))]);
        const px = where(f, DARK, 'footprint');
        expect(px.length, `${ox}, ${oy}`).toBe(2);
        expect(px[0][0]).toBeLessThan(5);
        expect(px[1][0]).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('leaves out what is too small to see, and small parts that are not essential', () => {
    const dot = (size: number, feature: boolean) => where(scene(10, [face, { ramp: DARK, at: [4.75, 4.75, size, size], feature }]), DARK, 'footprint').length;
    expect(dot(0.5, true)).toBe(1);
    expect(dot(0.375, true)).toBe(0);
    expect(dot(0.5, false)).toBe(0);
  });

  it('shows an eye beside hair in the same ramp', () => {
    // the fringe wins the row above; the eye straddles the next two
    const rects: Rect[] = [face, { ramp: DARK, at: [1, 1, 8, 3] }];
    const eye: Rect = { ramp: DARK, at: [4.7, 4.7, 0.6, 0.6], feature: true };
    expect(where(scene(10, [...rects, eye]), DARK, 'footprint').length).toBe(where(scene(10, rects), DARK, 'footprint').length + 1);
  });

  it('never draws a detail over what is in front of it, or outside the silhouette', () => {
    const hidden = scene(10, [face, { ramp: DARK, at: [4.7, 4.7, 0.6, 0.6], feature: true }, { ramp: STEEL, at: [1, 1, 8, 4], depth: 200 }, { ramp: STEEL, at: [1, 5.1, 8, 4], depth: 200 }]);
    expect(where(hidden, DARK, 'footprint')).toEqual([]);
    const f = scene(10, [face, { ramp: DARK, at: [8.6, 4.6, 0.6, 0.6], feature: true }]);
    const drawn = (m: Materials) => shadePixels(f, { ...settings, materials: m }).data.map((v) => (v ? 1 : 0));
    expect(drawn('footprint')).toEqual(drawn('classic'));
  });

  it('leaves the samples as they were, so they can be shaded again', () => {
    const f = scene(10, [face, { ramp: DARK, at: [4.7, 4.7, 0.6, 0.6], feature: true }]);
    const before = structuredClone(f);
    shadePixels(f, { ...settings, materials: 'footprint' });
    expect(f).toEqual(before);
  });
});

describe('marking essential details', () => {
  const mats = new MaterialLibrary();
  const marked = (m: ReturnType<typeof mats.get>) => m.uniforms.uFeature.value === 1;

  it('marks the parts asked for and every ramp that glows, under the same name', () => {
    expect(marked(mats.feature('dark'))).toBe(true);
    expect(marked(mats.get('dark'))).toBe(false);
    expect(marked(mats.get('arcane'))).toBe(true);
    expect(mats.feature('dark').name).toBe('dark');
  });

  it('recolours marked parts along with their ramp', () => {
    const m = mats.feature('team');
    mats.setRampColors('team', [[255, 0, 0], [255, 0, 0], [255, 0, 0], [255, 0, 0]]);
    expect(m.uniforms.uRamp.value[0].x).toBe(1);
  });
});

describe('feature diagnostics', () => {
  const eyeAt = (x: number) => scene(10, [face, { ramp: DARK, at: [x, 4.7, 0.6, 0.6], feature: true }]);
  const pixel = (d: Uint8ClampedArray, i: number) => Array.from(d.subarray(i * 4, i * 4 + 3));

  it('finds essential details that no pixel shows', () => {
    expect(frameFeatures(eyeAt(4.7), settings)).toMatchObject([{ ramp: DARK, shown: false }]);
    expect(frameFeatures(eyeAt(4.7), { ...settings, materials: 'footprint' })).toMatchObject([{ shown: true }]);
    expect(frameFeatures(scene(10, [face]), settings)).toEqual([]);
  });

  it('counts details lost and regained from frame to frame, the wrap only for loops', () => {
    // lost by the classic vote where it straddles pixels, shown where it fills one
    const big = scene(10, [face, { ramp: DARK, at: [4, 4, 1, 1], feature: true }]);
    const row = [big, eyeAt(4.7)];
    expect(featureContinuity(row, false, settings)).toEqual({ features: 2, missing: 1, lost: 1, regained: 0 });
    expect(featureContinuity(row, true, settings)).toEqual({ features: 2, missing: 1, lost: 1, regained: 1 });
    expect(featureContinuity(row, true, { ...settings, materials: 'footprint' })).toEqual({ features: 2, missing: 0, lost: 0, regained: 0 });
    expect(rowStats(row, true, settings)).toMatchObject({ features: 1, featuresMissing: 0.5, featuresLost: 0.5 });
  });

  it('draws the runner-up, the rule that chose each pixel, and what is missing', () => {
    const f = eyeAt(4.7);
    const i = 44;
    expect(pixel(runnerUpToRgba(f, PALETTE), 11)).toEqual([24, 24, 24]);
    expect(pixel(runnerUpToRgba(f, PALETTE), i)).not.toEqual([24, 24, 24]);
    expect(pixel(priorityToRgba(f, { ...settings, materials: 'footprint' }), i)).toEqual(WHY_RGB[Why.Footprint]);
    expect(pixel(priorityToRgba(f, settings), i)).toEqual([70, 70, 70]);
    const [r, g] = pixel(featuresToRgba(f, settings), i);
    expect(r > g).toBe(MISSING_RGB[0] > MISSING_RGB[1]);
    const [r2, g2] = pixel(featuresToRgba(f, { ...settings, materials: 'footprint' }), i);
    expect(r2 > g2).toBe(SHOWN_RGB[0] > SHOWN_RGB[1]);
  });
});
