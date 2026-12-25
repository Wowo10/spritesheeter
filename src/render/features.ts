/**
 * Feature-aware material sampling: which ramp each drawn pixel shows, when the one covering
 * most of it isn't the one that matters. The classic vote is by area, so a strap across a chest
 * or an eye that straddles two pixels never wins one and vanishes, or blinks as the unit moves.
 *
 * Two kinds of material may take a pixel from the ramp with the most samples (the winner):
 * - Thin parts, of any ramp that contrasts with the winner. A part's cross-section that is thin
 *   as ridge.ts has it, and shows nowhere, takes its most covered pixel. So a strap or a shaft
 *   held in front of the body is drawn one pixel wide, and never wider.
 * - Essential details: eyes, and whatever glows (see FEATURE_ALPHA). Their samples weigh
 *   FEATURE_WEIGHT times as much, and with `footprint` a detail big enough to see is always
 *   given a pixel. Only where it doesn't already show in the 8 pixels around, so it isn't grown.
 *
 * With `footprint`, a small eye (or a skull's mouth; see Detail) isn't left to any vote: it's
 * drawn as exactly one pixel, always in the same ramp, at its centre. A vote would show now its
 * socket, now its glow, on one pixel or two as it moves, which reads as blinking.
 *
 * The samples are of what's visible, so nothing hidden is ever drawn. Beyond that, a material
 * further from the camera than the winner never takes its pixel: a glimpse of the body between
 * an arm and a shield doesn't cut into either. And no pixel is left on its own but an essential
 * detail's: a thin part that comes out as a lone pixel is dropped.
 */
import { Detail } from './detail';
import { METAL_RAMPS, PALETTE, paletteIndex, RAMP_NAMES, rampIndex } from './palette';
import type { DetailSamples, FrameSamples, RampLayer } from './postprocess';
import { thinRuns, type AxisRuns } from './ridge';

/** How much more an essential detail's samples count than the winner's. */
export const FEATURE_WEIGHT = 3;
/** Essential details of at least this many pixels' worth of samples (over 3x3 pixels) get a pixel with `footprint`. */
export const MIN_FOOTPRINT = 0.25;
/** Thin parts must be at least this many pixels across to take a pixel, */
export const MIN_ACROSS = 0.35;
/** and this different from the winner (0-1, see rampContrast). */
export const MIN_CONTRAST = 0.15;
/** How much further than the winner a material may be, in steps of the depth channel (1/16 world unit): the same surface, give or take rounding. */
const DEPTH_SLACK = 1;
/** The same for essential details: in profile, an eye is set in this far from the side of the head. */
const FEATURE_DEPTH_SLACK = 3;

/** Details of at least this many pixels' worth of samples are drawn, */
export const MIN_DETAIL = 0.1;
/** and as one pixel up to this many; bigger ones (close-ups) have pixels enough for the vote. */
export const MAX_DETAIL = 3.5;

/** Why a pixel shows its ramp. */
export const Why = { Most: 0, Thin: 1, Weight: 2, Footprint: 3, Detail: 4 } as const;

/** What each pixel shows: the winner's samples, or those of the material that took the pixel. */
export interface ShownMaterials extends Omit<RampLayer, 'depth'> {
  why: Uint8Array;
  /** Which Detail each pixel was given to, or 0. */
  detail: Uint8Array;
}

/** Whether a detail is drawn as a single pixel, with `footprint`. */
export const isSmallDetail = (d: DetailSamples, ss: number): boolean => d.mass >= MIN_DETAIL * ss * ss && d.mass <= MAX_DETAIL * ss * ss;

const RAMP_COUNT = RAMP_NAMES.length;
const RUST = rampIndex('rust');
const IS_METAL = RAMP_NAMES.map((r) => METAL_RAMPS.includes(r));

/** How different two ramps look, 0 to 1: the distance between their second-lightest shades, in luma-weighted RGB. */
const CONTRAST = (() => {
  const table = new Float32Array(RAMP_COUNT * RAMP_COUNT);
  for (let a = 0; a < RAMP_COUNT; a++) {
    for (let b = 0; b < RAMP_COUNT; b++) {
      const [p, q] = [PALETTE[paletteIndex(a, 2)], PALETTE[paletteIndex(b, 2)]];
      table[a * RAMP_COUNT + b] = Math.sqrt(0.299 * (p[0] - q[0]) ** 2 + 0.587 * (p[1] - q[1]) ** 2 + 0.114 * (p[2] - q[2]) ** 2) / 255;
    }
  }
  return table;
})();
export const rampContrast = (a: number, b: number): number => CONTRAST[a * RAMP_COUNT + b];

/** Calls `visit` with the index of each of the 8 pixels around pixel i. */
export function around(i: number, w: number, h: number, visit: (j: number) => void): void {
  const x = i % w;
  const y = (i - x) / w;
  for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) {
    for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) if (v * w + u !== i) visit(v * w + u);
  }
}

/** Whether a pixel shows the essential detail in it: its ramp, and mostly for the detail's sake rather than for hair or cloth in the same ramp. */
export function showsFeature(f: FrameSamples, shown: Pick<ShownMaterials, 'ramp' | 'count'>, opaque: Uint8Array, i: number): boolean {
  return opaque[i] === 1 && f.feature.count[i] > 0 && shown.ramp[i] === f.feature.ramp[i] && f.feature.count[i] * 2 >= shown.count[i];
}

/** The samples of the essential detail in pixel i, over it and the 8 pixels around. */
export function featureMass(f: FrameSamples, i: number): number {
  let mass = f.feature.count[i];
  around(i, f.width, f.height, (j) => {
    if (f.feature.ramp[j] === f.feature.ramp[i]) mass += f.feature.count[j];
  });
  return mass;
}

/** What each of the `opaque` pixels shows; see above. `f` is left as it is. */
export function featureMaterials(f: FrameSamples, opaque: Uint8Array, footprint: boolean): ShownMaterials {
  const n = f.width * f.height;
  const out: ShownMaterials = { ramp: f.ramp.slice(), count: f.count.slice(), light: f.light.slice(), why: new Uint8Array(n), detail: new Uint8Array(n) };
  thinParts(f, opaque, out);
  const placed = footprint ? smallDetails(f, opaque, out) : [];
  essentialDetails(f, opaque, footprint, out, placed);
  return out;
}

function take(out: ShownMaterials, i: number, from: RampLayer, why: number): void {
  out.ramp[i] = from.ramp[i];
  out.count[i] = from.count[i];
  out.light[i] = from.light[i];
  out.why[i] = why;
}

function thinParts(f: FrameSamples, opaque: Uint8Array, out: ShownMaterials): void {
  const { width: w, height: h, ss } = f;
  const n = w * h;
  /** Whether runner-up `l` could take pixel i, its shape aside. */
  const mayTake = (l: RampLayer, i: number): boolean =>
    opaque[i] === 1 &&
    l.count[i] > 0 &&
    l.depth[i] + DEPTH_SLACK >= f.depth[i] &&
    rampContrast(l.ramp[i], f.ramp[i]) >= MIN_CONTRAST &&
    // rust is patches on a metal part, not a part
    !(l.ramp[i] === RUST && IS_METAL[f.ramp[i]]);

  const ramps = new Set<number>();
  for (const l of f.runners) for (let i = 0; i < n; i++) if (mayTake(l, i)) ramps.add(l.ramp[i]);
  if (ramps.size === 0) return;

  const counts = new Uint8Array(n);
  const taken: number[] = [];
  for (const ramp of ramps) {
    counts.fill(0);
    for (const l of [f, ...f.runners]) for (let i = 0; i < n; i++) if (l.ramp[i] === ramp) counts[i] = l.count[i];
    const { rows, cols } = thinRuns(counts, w, h, ss, Math.max(1, MIN_ACROSS * ss * ss));
    /** Whether pixel i is drawn for its cross-section, which stretches by `step`, and that shows nowhere yet. */
    const wanted = (runs: AxisRuns, i: number, step: number, lo: number, hi: number): boolean => {
      if (!runs.pick[i]) return false;
      for (let j = i - step; j >= lo && counts[j]; j -= step) if (opaque[j] && f.ramp[j] === ramp) return false;
      for (let j = i + step; j <= hi && counts[j]; j += step) if (opaque[j] && f.ramp[j] === ramp) return false;
      return true;
    };
    for (const l of f.runners) {
      for (let i = 0; i < n; i++) {
        if (l.ramp[i] !== ramp || !mayTake(l, i)) continue;
        const row = i - (i % w);
        if (!wanted(rows, i, 1, row, row + w - 1) && !wanted(cols, i, w, 0, n - 1)) continue;
        // of two thin parts in one pixel, the one with more samples (the first runner-up) keeps it
        if (out.why[i] !== Why.Most && out.count[i] >= l.count[i]) continue;
        take(out, i, l, Why.Thin);
        taken.push(i);
      }
    }
  }
  // no lone pixels: those with nothing of the same ramp around go back to the winner
  const lone = taken.filter((i) => {
    let joined = false;
    around(i, w, h, (j) => (joined ||= opaque[j] === 1 && out.ramp[j] === out.ramp[i]));
    return !joined;
  });
  for (const i of lone) take(out, i, f, Why.Most);
}

/** The eyes of one face: placed together, so the distance between them doesn't change with where they fall between pixels. */
const PAIRS: readonly (readonly [Detail, Detail])[] = [[Detail.EyeL, Detail.EyeR], [Detail.BeastEyeL, Detail.BeastEyeR]];

/** The layer with the most samples in pixel i of a ramp that isn't one of `ramps`. */
const layerWithout = (f: FrameSamples, i: number, ramps: ReadonlySet<number>): RampLayer | undefined => [f, ...f.runners].find((l) => l.count[i] > 0 && !ramps.has(l.ramp[i]));

/** Eyes this much closer or further apart than usual for the row (in pixels) are a head turning, not wavering. */
const PAIR_BAND = 0.75;

/**
 * The frames of a row with each pair of eyes as far apart as they are in its median frame,
 * about the same middle, except where the head turns: a distance near a half would otherwise
 * round one way and the other from frame to frame. The frames given are left as they are.
 */
export function steadyPairs(frames: readonly FrameSamples[]): FrameSamples[] {
  let out = [...frames];
  for (const [l, r] of PAIRS) {
    const gaps = out.map((f) => {
      const [a, b] = [f.details.find((d) => d.id === l), f.details.find((d) => d.id === r)];
      return a && b ? { a, b, x: b.x - a.x, y: b.y - a.y } : null;
    });
    const median = (axis: 'x' | 'y') => gaps.flatMap((g) => (g ? [g[axis]] : [])).sort((p, q) => p - q)[Math.floor(gaps.filter((g) => g).length / 2)];
    const [mx, my] = [median('x'), median('y')];
    out = out.map((f, k) => {
      const g = gaps[k];
      if (!g || Math.abs(g.x - mx) > PAIR_BAND || Math.abs(g.y - my) > PAIR_BAND) return f;
      const moved = (d: DetailSamples, side: number) => ({ ...d, x: (g.a.x + g.b.x + side * mx) / 2, y: (g.a.y + g.b.y + side * my) / 2 });
      return { ...f, details: f.details.map((d) => (d === g.a ? moved(d, -1) : d === g.b ? moved(d, 1) : d)) };
    });
  }
  return out;
}

/** A pair of eyes less than this many pixels apart sideways (and twice that in all) is a face seen from the side. */
const PROFILE = 1;

/** Draws each small detail as one pixel; returns their ids. */
function smallDetails(f: FrameSamples, opaque: Uint8Array, out: ShownMaterials): Detail[] {
  const { width: w, height: h } = f;
  let small = f.details.filter((d) => isSmallDetail(d, f.ss));
  const cleared = small;
  const at = new Map(small.map((d) => [d.id, [Math.floor(d.x), Math.floor(d.y)]]));
  for (const [l, r] of PAIRS) {
    const [a, b] = [small.find((d) => d.id === l), small.find((d) => d.id === r)];
    if (!a || !b) continue;
    if (Math.abs(a.x - b.x) < PROFILE && Math.hypot(a.x - b.x, a.y - b.y) < 2 * PROFILE) {
      // the face from the side: the far eye only peeks out behind the near one, or doesn't
      const far = a.depth < b.depth || (a.depth === b.depth && a.y < b.y) ? a : b;
      small = small.filter((d) => d !== far);
      continue;
    }
    // each axis: the distance rounded, then the first eye's place for that distance about their middle
    const place = (p: number, q: number) => {
      const apart = Math.round(q - p);
      const first = Math.floor((p + q - apart) / 2);
      return [first, first + apart];
    };
    const [ax, bx] = place(a.x, b.x);
    const [ay, by] = place(a.y, b.y);
    at.set(l, [ax, ay]).set(r, [bx, by]);
  }
  // under the eyes, never between them: on their row it'd read as a third eye
  const mouth = small.find((d) => d.id === Detail.Mouth);
  const eyes = small.filter((d) => d.id === Detail.EyeL || d.id === Detail.EyeR);
  if (mouth && eyes.length && eyes.every((e) => mouth.y > e.y)) {
    const [x, y] = at.get(mouth.id)!;
    const [p, q] = eyes.map((e) => at.get(e.id)!);
    // midway between level eyes, where there is a pixel midway
    const middle = q && p[1] === q[1] && (p[0] + q[0]) % 2 === 0 ? (p[0] + q[0]) / 2 : x;
    at.set(mouth.id, [middle, Math.max(y, ...eyes.map((e) => at.get(e.id)![1] + 1))]);
  }
  // the pixels that show a small detail's own samples go back to what's around it
  const ids = new Map<number, DetailSamples>(cleared.map((d) => [d.id, d]));
  const parts = new Set(cleared.flatMap((d) => d.ramps));
  for (let i = 0; i < out.ramp.length; i++) {
    // mostly the detail's samples: not hair or cloth that happens to be in the same ramp
    if (!opaque[i] || !ids.get(f.detail[i])?.ramps.includes(out.ramp[i]) || f.detailCount[i] * 2 < out.count[i]) continue;
    let from = i;
    let other = layerWithout(f, i, parts);
    // all socket: the face beside it, where most of a pixel is
    if (!other) {
      around(i, w, h, (j) => {
        const l = opaque[j] ? layerWithout(f, j, parts) : undefined;
        if (l && l.depth[j] + DEPTH_SLACK >= f.depth[i] && (!other || l.count[j] > other.count[from])) [other, from] = [l, j];
      });
    }
    if (!other) continue;
    out.ramp[i] = other.ramp[from];
    out.count[i] = other.count[from];
    out.light[i] = other.light[from];
    out.why[i] = Why.Detail;
  }
  const free = (i: number, d: DetailSamples) => opaque[i] === 1 && out.why[i] !== Why.Footprint && d.depth + FEATURE_DEPTH_SLACK >= f.depth[i];
  for (const d of small) {
    const [x, y] = at.get(d.id)!;
    let i = x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    if (i < 0 || !free(i, d)) {
      // off the silhouette or behind something: the free pixel with the most of it, if any
      i = -1;
      for (let j = 0; j < out.ramp.length; j++) if (f.detail[j] === d.id && free(j, d) && (i < 0 || f.feature.count[j] > f.feature.count[i])) i = j;
      if (i < 0) continue;
    }
    out.ramp[i] = d.ramp;
    // the light of all of it, not of what's in this pixel; its average is all that's read
    out.count[i] = 1;
    out.light[i] = Math.round(d.light / d.count);
    out.why[i] = Why.Footprint;
    out.detail[i] = d.id;
  }
  return cleared.map((d) => d.id);
}

function essentialDetails(f: FrameSamples, opaque: Uint8Array, footprint: boolean, out: ShownMaterials, placed: readonly number[]): void {
  const { width: w, height: h, ss, feature } = f;
  const candidates: number[] = [];
  for (let i = 0; i < feature.count.length; i++) if (feature.count[i] && opaque[i] && !placed.includes(f.detail[i]) && !showsFeature(f, out, opaque, i)) candidates.push(i);
  // the most covered first, so a detail lands where most of it is and the rest of it finds it shown
  candidates.sort((a, b) => feature.count[b] - feature.count[a] || a - b);
  for (const i of candidates) {
    if (feature.depth[i] + FEATURE_DEPTH_SLACK < f.depth[i]) continue;
    let shown = false;
    around(i, w, h, (j) => (shown ||= feature.ramp[j] === feature.ramp[i] && showsFeature(f, out, opaque, j)));
    if (shown) continue;
    if (feature.count[i] * FEATURE_WEIGHT > f.count[i]) take(out, i, feature, Why.Weight);
    else if (footprint && featureMass(f, i) >= MIN_FOOTPRINT * ss * ss) take(out, i, feature, Why.Footprint);
  }
}
