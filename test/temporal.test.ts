import { describe, expect, it } from 'vitest';
import { PALETTE, paletteIndex, SHADES } from '../src/render/palette';
import { COVERAGE_BAND, minCovered, sampleFrame, shadeSequence, shadeStages, SHADE_BAND, type FrameSamples, type PostprocessSettings, type ShadeStages, type Temporal } from '../src/render/postprocess';
import { ridgeCoverage } from '../src/render/ridge';
import { shadeSprites, type Direction } from '../src/render/spriteRenderer';
import { art, randomPass, STEP } from './passes';

const SS = 8;
const base: PostprocessSettings = { coverage: 0.3, thresholds: [0.4, 0.62, 0.86], outline: 'none' };
const held = (temporal: Temporal, extra: Partial<PostprocessSettings> = {}): PostprocessSettings => ({ ...base, temporal, ...extra });
const MIN = minCovered(SS, 0.3);
const BAND = Math.round(SS * SS * COVERAGE_BAND);

/** One pixel with `n` of its samples covered, lit at `light`. */
function px(n: number, light = 0.9): FrameSamples {
  const buf = new Uint8Array(SS * SS * 4);
  for (let i = 0; i < n; i++) buf.set([2 * STEP, Math.round(light * 255), 0, 255], i * 4);
  return sampleFrame(buf, 1, 1, SS, STEP);
}
const drawn = (st: ShadeStages[]) => st.map((s) => (s.final.data[0] ? 1 : 0));
const shades = (st: ShadeStages[]) => st.map((s) => (s.final.data[0] - 1) % SHADES);

describe('holding coverage between frames', () => {
  it('keeps a pixel near the threshold as it was, and changes it once it is clearly past', () => {
    const row = [MIN + 10, MIN - 1, MIN + 1, MIN - BAND, MIN - BAND - 1, MIN + 1, MIN + BAND - 1, MIN + BAND].map((n) => px(n));
    expect(drawn(shadeSequence(row, held('off'), false))).toEqual([1, 0, 1, 0, 0, 1, 1, 1]);
    expect(drawn(shadeSequence(row, held('coverage'), false))).toEqual([1, 1, 1, 1, 0, 0, 0, 1]);
  });

  it('leaves the first frame of a one-shot to the threshold', () => {
    expect(drawn(shadeSequence([px(MIN - 1), px(MIN - 1)], held('coverage'), false))).toEqual([0, 0]);
    expect(drawn(shadeSequence([px(MIN), px(MIN - 1)], held('coverage'), false))).toEqual([1, 1]);
  });

  it('holds the first frame of a loop to its last', () => {
    // near the threshold all along but for the last frame, which is well over it
    const row = [px(MIN - 1), px(MIN + 1), px(64)];
    expect(drawn(shadeSequence(row, held('coverage'), false))).toEqual([0, 0, 1]);
    expect(drawn(shadeSequence(row, held('coverage'), true))).toEqual([1, 1, 1]);
  });

  it('comes out the same whichever frame the loop is started from', () => {
    for (const downsample of ['classic', 'ridge'] as const) {
      const row = [1, 2, 3, 4, 5].map((seed) => sampleFrame(randomPass(16, 4, seed), 16, 16, 4, STEP));
      const s = held('coverage+shade', { downsample });
      const whole = shadeSequence(row, s, true).map((st) => st.final.data);
      for (let k = 1; k < row.length; k++) {
        const turned = shadeSequence([...row.slice(k), ...row.slice(0, k)], s, true).map((st) => st.final.data);
        expect([...turned.slice(row.length - k), ...turned.slice(0, row.length - k)]).toEqual(whole);
      }
    }
  });

  it('never draws a pixel with nothing in it', () => {
    expect(drawn(shadeSequence([px(64), px(0), px(64)], held('coverage', { coverage: 0.01 }), true))).toEqual([1, 0, 1]);
  });

  it('leaves no bump or notch of one pixel on a straight edge, but holds an edge as a whole', () => {
    // a 5 px wide block whose top row is covered as given, over two full rows
    const block = (top: number[]) => {
      const buf = new Uint8Array(7 * SS * 7 * SS * 4);
      const covered = [...Array(14).fill(0), ...[0, ...top, 0], ...Array.from({ length: 14 }, (_, i) => (i % 7 > 0 && i % 7 < 6 ? 64 : 0)), ...Array(14).fill(0)];
      covered.forEach((n, i) => {
        for (let k = 0; k < n; k++) buf.set([2 * STEP, 200, 0, 255], (((6 - Math.floor(i / 7)) * SS + (k >> 3)) * 7 * SS + (i % 7) * SS + (k & 7)) * 4);
      });
      return sampleFrame(buf, 7, 7, SS, STEP);
    };
    const top = (rows: number[][]) => Array.from(shadeSequence(rows.map(block), held('coverage'), false).at(-1)!.shaded.data.subarray(15, 20), (v) => (v ? 1 : 0)).join('');
    const [on, off] = [MIN + 10, MIN - 2];
    expect(top([[0, 0, on, 0, 0], [0, 0, off, 0, 0]])).toBe('00000');
    expect(top([[on, on, 0, on, on], [on, on, MIN + 2, on, on]])).toBe('11111');
    expect(top([[on, on, on, on, on], [off, off, off, off, off]])).toBe('11111');
  });

  it('keeps ridge parts one pixel wide, on the same pixel until the other is clearly more covered', () => {
    // a thin upright part over two columns, with these samples of 64 in each
    const part = (left: number, right: number) => ({ width: 4, height: 6, ss: SS, covered: Uint8Array.from({ length: 24 }, (_, i) => [0, left, right, 0][i % 4]) });
    const column = (m: Uint8Array) => {
      for (let y = 0; y < 6; y++) expect(m.subarray(y * 4, y * 4 + 4)).toEqual(m.subarray(0, 4));
      expect(m.subarray(0, 4).filter((v) => v).length).toBe(1);
      return m.indexOf(1);
    };
    const first = ridgeCoverage(part(32, 28), MIN);
    expect(column(first)).toBe(1);
    expect(column(ridgeCoverage(part(28, 32), MIN))).toBe(2);
    expect(column(ridgeCoverage(part(28, 32), MIN, first, BAND))).toBe(1);
    expect(column(ridgeCoverage(part(20, 40), MIN, first, BAND))).toBe(2);
  });
});

describe('holding shades between frames', () => {
  const t = base.thresholds[1];
  const row = [t + 0.1, t - SHADE_BAND / 2, t + 0.01, t - SHADE_BAND * 1.5, t + SHADE_BAND / 2].map((l) => px(64, l));

  it('keeps a shade until the light is clearly past the threshold', () => {
    expect(shades(shadeSequence(row, held('coverage+shade'), false))).toEqual([2, 2, 2, 1, 1]);
  });

  it('is a choice of its own: coverage alone leaves shades to the thresholds', () => {
    expect(shades(shadeSequence(row, held('coverage'), false))).toEqual([2, 1, 2, 1, 2]);
  });

  it('never holds a shade over from another material, or across two thresholds', () => {
    const other = sampleFrame(new Uint8Array(px(0).ramp.length * 256).map((_, i) => [3 * STEP, Math.round((t - 0.01) * 255), 0, 255][i % 4]), 1, 1, SS, STEP);
    expect(shadeSequence([row[0], other], held('coverage+shade'), false)[1].final.data[0]).toBe(paletteIndex(2, 1));
    expect(shades(shadeSequence([px(64, 0.95), px(64, t - 0.01)], held('coverage+shade'), false))).toEqual([3, 1]);
  });
});

describe('what frames are held to', () => {
  const frames = (seed: number) => [seed, seed + 1, seed + 2].map((s) => sampleFrame(randomPass(16, 4, s), 16, 16, 4, STEP));

  it('off, or absent, shades every frame on its own', () => {
    const row = frames(1);
    const alone = row.map((f) => shadeStages(f, base).final.data);
    expect(shadeSequence(row, held('off'), true).map((s) => s.final.data)).toEqual(alone);
    expect(shadeSequence(row, base, true).map((s) => s.final.data)).toEqual(alone);
  });

  it('each direction, and each row, is held only to itself', () => {
    const s = held('coverage+shade');
    const [a, b] = [frames(1), frames(7)];
    const both = shadeSprites(new Map<Direction, FrameSamples[]>([['S', a], ['E', b]]), s, true);
    const swapped = shadeSprites(new Map<Direction, FrameSamples[]>([['S', b], ['E', a]]), s, true);
    expect(both.get('S')).toEqual(swapped.get('E'));
    expect(both.get('E')).toEqual(swapped.get('S'));
    // shading another row in between changes nothing
    expect(shadeSprites(new Map([['S' as Direction, a]]), s, true).get('S')).toEqual(both.get('S'));
  });

  it('outlines and dithers after holding, so a see-through row still shimmers', () => {
    const f = (phase: number) => sampleFrame(art(Array(16).fill('A'.repeat(16))), 4, 4, 4, STEP, 0.5, phase);
    const [a, b] = shadeSequence([f(0), f(1)], held('coverage+shade'), true).map((s) => s.final.data);
    expect(a).not.toEqual(b);
  });

  it('only ever uses the palette', () => {
    for (const st of shadeSequence(frames(3), held('coverage+shade', { materials: 'footprint', downsample: 'ridge', outline: 'gapBlack' }), true)) {
      expect(Math.max(...st.final.data)).toBeLessThan(PALETTE.length);
    }
  });
});
