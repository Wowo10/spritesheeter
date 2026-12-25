import { coloredOutline } from './coloredOutline';
import { gapBlackOutline, stableColoredOutline } from './gapOutline';
import { MAGIC_RAMPS, OUTLINE_INDEX, paletteIndex, RAMP_NAMES, rampIndex, SHADES } from './palette';
import type { PortraitBackground } from './portrait';
import { type Detail, DETAIL_COUNT, FEATURE_ALPHA } from './detail';
import { featureMaterials, steadyPairs } from './features';
import { heldMin, ridgeCoverage } from './ridge';

/** Sprite frame as palette indices, row-major from the top-left; 0 is transparent. */
export interface IndexedFrame {
  width: number;
  height: number;
  data: Uint8Array;
}

export type Outline = 'none' | 'inner' | 'outer' | 'colored' | 'stableColored' | 'gapBlack';

/** How coverage decides which pixels are opaque: a fixed threshold, or ridge-preserving (see ridge.ts). */
export type Downsample = 'classic' | 'ridge';

/**
 * What the gapBlack outline does with pinholes (see pinholes in gapOutline.ts): fills them, or
 * leaves them open as it did before they were filled.
 */
export type Pinholes = 'fill' | 'open';

/**
 * Which material a pixel shows: classic, the one with the most samples; features, that unless a
 * thin part or an essential detail in the block should win (see features.ts); footprint, as
 * features, and every essential detail big enough to see gets at least one pixel.
 */
export type Materials = 'classic' | 'features' | 'footprint';

/**
 * What stays as it was in the frame before when it's near a threshold: nothing, whether a pixel
 * is drawn, or that and its shade. See shadeSequence.
 */
export type Temporal = 'off' | 'coverage' | 'coverage+shade';

const RAMP_COUNT = RAMP_NAMES.length;
const GLOWS = RAMP_NAMES.map((r) => MAGIC_RAMPS.includes(r));

export interface PostprocessSettings {
  /** Fraction of a block that must be covered for the output pixel to be opaque. */
  coverage: number;
  /** Light thresholds between shades 0|1, 1|2 and 2|3. */
  thresholds: [number, number, number];
  outline: Outline;
  /** classic when absent. */
  downsample?: Downsample;
  /** Only for the gapBlack outline; fill when absent. */
  pinholes?: Pinholes;
  /** classic when absent. */
  materials?: Materials;
  /** off when absent. Only for frames shaded as a sequence. */
  temporal?: Temporal;
}

/** One ramp per pixel (or NO_RAMP): how many samples of the block it has, their light summed, and how near they are on average (0-255, 255 nearest). */
export interface RampLayer {
  ramp: Uint8Array;
  count: Uint8Array;
  light: Uint16Array;
  depth: Uint8Array;
}

/**
 * A frame's supersampled render gathered per output pixel, before it's shaded: enough to shade
 * it again with other outline, coverage or thresholds without rendering it again.
 */
export interface FrameSamples extends RampLayer {
  width: number;
  height: number;
  /** Supersampling: each output pixel gathered an ss x ss block. */
  ss: number;
  // ramp, count, light and depth are those of the ramp covering most of each pixel's block
  /** How many samples of each block are covered at all. */
  covered: Uint8Array;
  /** The ramps with the second and third most samples of each block. */
  runners: RampLayer[];
  /** The samples of each block on essential details (see FEATURE_ALPHA), counted in the layers above too: those of the ramp with the most of them. */
  feature: RampLayer;
  /** The Detail with the most samples in each block, or 0, and how many it has. */
  detail: Uint8Array;
  detailCount: Uint8Array;
  /** Every Detail in the frame, by id. */
  details: DetailSamples[];
  /** Dithered to this opacity once shaded, the pattern shifted sideways by phase. */
  opacity: number;
  phase: number;
}

export const NO_RAMP = 255;

/** What a frame has of one Detail, over all its pixels. */
export interface DetailSamples {
  id: Detail;
  /** Its samples, whatever their ramp, and their centre in output pixels from the top-left corner. */
  mass: number;
  x: number;
  y: number;
  /** The ramp it's drawn in: the one that glows if any does, else the one with the most samples; with that ramp's samples, light and mean depth. */
  ramp: number;
  count: number;
  light: number;
  depth: number;
  /** Every ramp it has samples in. */
  ramps: number[];
}

/** Ramps kept per pixel besides the one covering most of it. */
export const RUNNERS = 2;

export function emptyLayer(n: number): RampLayer {
  return { ramp: new Uint8Array(n).fill(NO_RAMP), count: new Uint8Array(n), light: new Uint16Array(n), depth: new Uint8Array(n) };
}

/** Supersampling up to which a block's sample counts fit their 8 bits. */
export const MAX_SUPERSAMPLE = 15;

/**
 * Gathers the supersampled sprite pass per output pixel. The buffer is RGBA8 straight from
 * WebGL (bottom row first) of size (w*ss) x (h*ss): ramp id in red, light in green, nearness in
 * blue, essential details marked in alpha. Each pixel keeps the ramp covering most of its block
 * (the first one seen wins a tie) and the light of just that ramp's samples, so colours never
 * bleed between materials; the runners-up and the essential details are kept beside it, for
 * settings.materials to choose from.
 */
export function sampleFrame(buf: Uint8Array, width: number, height: number, ss: number, idStep: number, opacity = 1, phase = 0): FrameSamples {
  if (ss > MAX_SUPERSAMPLE) throw new Error(`sampleFrame: supersample ${ss} is over ${MAX_SUPERSAMPLE}`);
  const srcW = width * ss;
  const n = width * height;
  const f: FrameSamples = {
    width,
    height,
    ss,
    ...emptyLayer(n),
    covered: new Uint8Array(n),
    runners: Array.from({ length: RUNNERS }, () => emptyLayer(n)),
    feature: emptyLayer(n),
    detail: new Uint8Array(n),
    detailCount: new Uint8Array(n),
    details: [],
    opacity,
    phase,
  };
  // samples and summed light per ramp in the current block, and which ramps it has
  const counts = new Uint8Array(RAMP_COUNT);
  const lights = new Uint16Array(RAMP_COUNT);
  const depths = new Uint16Array(RAMP_COUNT);
  const seen = new Uint8Array(RAMP_COUNT);
  // the same for just the samples on essential details
  const fCounts = new Uint8Array(RAMP_COUNT);
  const fLights = new Uint16Array(RAMP_COUNT);
  const fDepths = new Uint16Array(RAMP_COUNT);
  // per Detail: its samples in the block; and over the frame, their positions summed, and per ramp their count, light and depth
  const dCounts = new Uint8Array(DETAIL_COUNT);
  const dSums = Array.from({ length: DETAIL_COUNT }, () => ({ mass: 0, x: 0, y: 0, ramps: new Map<number, { count: number; light: number; depth: number }>() }));
  const layers: RampLayer[] = [f, ...f.runners];
  const put = (l: RampLayer, o: number, ramp: number, count: number, light: number, depth: number) => {
    l.ramp[o] = ramp;
    l.count[o] = count;
    l.light[o] = light;
    l.depth[o] = Math.round(depth / count);
  };

  for (let oy = 0; oy < height; oy++) {
    // WebGL rows start at the bottom
    const sy0 = (height - 1 - oy) * ss;
    for (let ox = 0; ox < width; ox++) {
      let seenCount = 0;
      let covered = 0;
      for (let dy = 0; dy < ss; dy++) {
        let i = ((sy0 + dy) * srcW + ox * ss) * 4;
        for (let dx = 0; dx < ss; dx++, i += 4) {
          if (buf[i + 3] === 0) continue;
          const ramp = Math.round(buf[i] / idStep) - 1;
          if (ramp < 0 || ramp >= RAMP_COUNT) continue;
          covered++;
          if (counts[ramp]++ === 0) seen[seenCount++] = ramp;
          lights[ramp] += buf[i + 1];
          depths[ramp] += buf[i + 2];
          if (buf[i + 3] !== 255 && buf[i + 3] >= FEATURE_ALPHA) {
            const id = buf[i + 3] - FEATURE_ALPHA;
            if (id > 0 && id < DETAIL_COUNT) {
              dCounts[id]++;
              const d = dSums[id];
              d.mass++;
              d.x += ox * ss + dx + 0.5;
              d.y += (oy + 1) * ss - dy - 0.5;
              let r = d.ramps.get(ramp);
              if (!r) d.ramps.set(ramp, (r = { count: 0, light: 0, depth: 0 }));
              r.count++;
              r.light += buf[i + 1];
              r.depth += buf[i + 2];
            }
            fCounts[ramp]++;
            fLights[ramp] += buf[i + 1];
            fDepths[ramp] += buf[i + 2];
          }
        }
      }
      if (seenCount === 0) continue;
      const o = oy * width + ox;
      f.covered[o] = covered;
      // the counters are cleared for the next block as they're read
      for (let k = 0; k < seenCount; k++) {
        const ramp = seen[k];
        // into the layers by count, a tie after the ones seen first; the least drops out
        let at = layers.length;
        while (at > 0 && counts[ramp] > layers[at - 1].count[o]) at--;
        for (let j = layers.length - 1; j > at; j--) {
          const [from, to] = [layers[j - 1], layers[j]];
          to.ramp[o] = from.ramp[o];
          to.count[o] = from.count[o];
          to.light[o] = from.light[o];
          to.depth[o] = from.depth[o];
        }
        if (at < layers.length) put(layers[at], o, ramp, counts[ramp], lights[ramp], depths[ramp]);
        if (fCounts[ramp] > f.feature.count[o]) put(f.feature, o, ramp, fCounts[ramp], fLights[ramp], fDepths[ramp]);
        counts[ramp] = lights[ramp] = depths[ramp] = 0;
        fCounts[ramp] = fLights[ramp] = fDepths[ramp] = 0;
      }
      if (f.feature.count[o]) {
        let most = 0;
        for (let id = 1; id < DETAIL_COUNT; id++) {
          if (dCounts[id] > most) {
            most = dCounts[id];
            f.detail[o] = id;
            f.detailCount[o] = most;
          }
          dCounts[id] = 0;
        }
      }
    }
  }
  dSums.forEach(({ mass, x, y, ramps }, id) => {
    if (!mass) return;
    const [ramp, r] = [...ramps].sort(([a, p], [b, q]) => Number(GLOWS[b]) - Number(GLOWS[a]) || q.count - p.count || a - b)[0];
    f.details.push({ id: id as Detail, mass, x: x / mass / ss, y: y / mass / ss, ramp, count: r.count, light: r.light, depth: Math.round(r.depth / r.count), ramps: [...ramps.keys()] });
  });
  return f;
}

/** Covered samples a block needs for its pixel to be opaque; always at least one. */
export function minCovered(ss: number, coverage: number): number {
  return Math.max(1, Math.round(ss * ss * coverage));
}

/** How far past the coverage threshold a pixel's coverage must go to change it from the frame before, as a fraction of its block. */
export const COVERAGE_BAND = 0.08;
/** How far past a shade threshold a pixel's light must go to change its shade from the frame before. */
export const SHADE_BAND = 0.03;

/**
 * Which pixels are opaque (1): with classic downsampling, those with enough of their block
 * covered. With `prev`, the pixels drawn in the frame before, one near the threshold stays as it was.
 */
export function coverageMask(f: FrameSamples, settings: Pick<PostprocessSettings, 'coverage' | 'downsample'>, prev?: Uint8Array): Uint8Array {
  const min = minCovered(f.ss, settings.coverage);
  const band = prev ? Math.round(f.ss * f.ss * COVERAGE_BAND) : 0;
  // an empty pixel is never drawn, however low the threshold
  const mask = (prev?: Uint8Array): Uint8Array =>
    settings.downsample === 'ridge' ? ridgeCoverage(f, min, prev, band) : f.covered.map((c, i) => (c >= heldMin(min, band, prev?.[i]) ? 1 : 0));
  return prev ? smoothHeld(mask(prev), mask(), f.width, f.height) : mask();
}

/**
 * `held` without the bumps and notches that holding single pixels leaves on a straight edge:
 * one that sticks out of the edge, or is missing from it, on its own is as `plain` (nothing
 * held) has it. The tip of a thin part has no edge beside it, so it's still held.
 */
function smoothHeld(held: Uint8Array, plain: Uint8Array, w: number, h: number): Uint8Array {
  const out = held.slice();
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? held[y * w + x] : 0);
  for (let i = 0; i < out.length; i++) {
    if (held[i] === plain[i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    const v = held[i];
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      // the row it stands on (all of the other kind than what's around it), and what's beside it
      const base = [-1, 0, 1].every((k) => at(x + dx + k * dy, y + dy + k * dx) === 1);
      const beside = [-1, 1].every((k) => at(x + k * dy, y + k * dx) !== v);
      if (base && beside && at(x - dx, y - dy) === 0) out[i] = plain[i];
    }
  }
  return out;
}

type PixelSettings = Pick<PostprocessSettings, 'coverage' | 'thresholds' | 'downsample' | 'materials' | 'temporal'>;

/**
 * The pixels coverageMask makes opaque, each shaded from the average light of the ramp it shows
 * (settings.materials). `prev` is the frame before as this shaded it, for settings.temporal.
 */
export function shadePixels(f: FrameSamples, settings: PixelSettings, prev?: IndexedFrame): IndexedFrame {
  const out = new Uint8Array(f.width * f.height);
  const before = settings.temporal && settings.temporal !== 'off' ? prev?.data : undefined;
  const opaque = coverageMask(f, settings, before);
  const featured = settings.materials && settings.materials !== 'classic' ? featureMaterials(f, opaque, settings.materials === 'footprint') : null;
  const shown = featured ?? f;
  const eyes = featured?.detail;
  const holdShade = settings.temporal === 'coverage+shade' ? before : undefined;
  const t = settings.thresholds;
  const [t0, t1, t2] = t;
  for (let i = 0; i < out.length; i++) {
    if (f.ramp[i] === NO_RAMP || !opaque[i]) continue;
    const light = shown.light[i] / shown.count[i] / 255;
    let shade = light < t0 ? 0 : light < t1 ? 1 : light < t2 ? 2 : 3;
    // a small eye that glows is always the same colour, however its face is lit; the lightest shade is nearly white
    if (eyes?.[i] && GLOWS[shown.ramp[i]]) shade = 2;
    if (holdShade?.[i] && !(eyes?.[i] && GLOWS[shown.ramp[i]])) {
      // still the same ramp, one shade away and barely over the threshold between them: as it was
      const was = holdShade[i] - paletteIndex(shown.ramp[i], 0);
      if (was >= 0 && was < SHADES && Math.abs(was - shade) === 1 && Math.abs(light - t[Math.min(was, shade)]) < SHADE_BAND) shade = was;
    }
    out[i] = paletteIndex(shown.ramp[i], shade);
  }
  return { width: f.width, height: f.height, data: out };
}

/** What shadeFrame makes of a frame after each of its steps; a step with nothing to do passes its frame on. */
export interface ShadeStages {
  shaded: IndexedFrame;
  outlined: IndexedFrame;
  final: IndexedFrame;
}

/** The outlines that live in modules of their own. */
const OUTLINERS: Record<'colored' | 'stableColored' | 'gapBlack', (f: IndexedFrame, settings: PostprocessSettings) => IndexedFrame> = {
  colored: coloredOutline,
  stableColored: stableColoredOutline,
  gapBlack: (f, s) => gapBlackOutline(f, { fillPinholes: s.pinholes !== 'open' }),
};

export function shadeStages(f: FrameSamples, settings: PostprocessSettings, glow: readonly number[] = []): ShadeStages {
  return finishStages(shadePixels(f, settings), f, settings, glow);
}

function finishStages(shaded: IndexedFrame, f: FrameSamples, settings: PostprocessSettings, glow: readonly number[]): ShadeStages {
  const o = settings.outline;
  const outlined = o === 'none' ? shaded : o === 'inner' || o === 'outer' ? outline(shaded, o) : OUTLINERS[o](shaded, settings);
  return { shaded, outlined, final: dither(outlined, f.opacity, f.phase, glow) };
}

/** Most times round a loop shadeSequence goes to find one that joins up. */
const MAX_LAPS = 4;

/**
 * shadeStages for the frames of one row seen from one direction, in order. With
 * settings.temporal, each frame is held to the one before it, so pixels near a threshold don't
 * blink. In a loop the first follows the last: it's gone round again until the last frame comes
 * out as the one the first was held to, so the wrap is as steady as the rest. Nothing is kept
 * between calls, so rows and directions never affect each other.
 */
export function shadeSequence(frames: readonly FrameSamples[], settings: PostprocessSettings, loop: boolean, glow: readonly number[] = []): ShadeStages[] {
  if (!settings.temporal || settings.temporal === 'off' || frames.length < 2) return frames.map((f) => shadeStages(f, settings, glow));
  if (settings.materials === 'footprint') frames = steadyPairs(frames);
  let shaded: IndexedFrame[] = [];
  let before = loop ? shadePixels(frames[frames.length - 1], settings) : undefined;
  for (let lap = 0; lap < (loop ? MAX_LAPS : 1); lap++) {
    const start = before;
    shaded = frames.map((f) => (before = shadePixels(f, settings, before)));
    if (start?.data.every((v, i) => v === before!.data[i])) break;
  }
  return frames.map((f, k) => finishStages(shaded[k], f, settings, glow));
}

/**
 * Shades gathered samples into an indexed frame (see shadePixels). Then outlined, then dithered
 * see-through (after the outline, so the edge isn't drawn around every hole); `glow` ramps
 * fade slower, see dither.
 */
export function shadeFrame(f: FrameSamples, settings: PostprocessSettings, glow: readonly number[] = []): IndexedFrame {
  return shadeStages(f, settings, glow).final;
}

/** Downscales the supersampled sprite pass (see sampleFrame) straight into an opaque indexed frame. */
export function downscaleFrame(buf: Uint8Array, width: number, height: number, ss: number, idStep: number, settings: PostprocessSettings): IndexedFrame {
  return shadeFrame(sampleFrame(buf, width, height, ss, idStep), settings);
}

/** Whether pixel (x, y) is opaque; outside the frame counts as transparent. */
function opaqueAt(f: IndexedFrame, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < f.width && y < f.height && f.data[y * f.width + x] !== 0;
}

/** Whether any of the 4 neighbours of (x, y) is opaque (or, with wantOpaque false, transparent). */
function touches(f: IndexedFrame, x: number, y: number, wantOpaque: boolean): boolean {
  return (
    opaqueAt(f, x + 1, y) === wantOpaque ||
    opaqueAt(f, x - 1, y) === wantOpaque ||
    opaqueAt(f, x, y + 1) === wantOpaque ||
    opaqueAt(f, x, y - 1) === wantOpaque
  );
}

/**
 * inner: edge pixels drop to the darkest shade of their own ramp;
 * outer: a 1 px dark line is added around the silhouette.
 * (colored is coloredOutline; stableColored and gapBlack are in gapOutline.ts.)
 */
export function outline(f: IndexedFrame, mode: 'inner' | 'outer'): IndexedFrame {
  const data = new Uint8Array(f.data);
  for (let y = 0; y < f.height; y++) {
    for (let x = 0; x < f.width; x++) {
      const i = y * f.width + x;
      const v = f.data[i];
      if (mode === 'inner' && v !== 0 && touches(f, x, y, false)) {
        data[i] = v - ((v - 1) % SHADES);
      } else if (mode === 'outer' && v === 0 && touches(f, x, y, true)) {
        data[i] = OUTLINE_INDEX;
      }
    }
  }
  return { ...f, data };
}

/** 4x4 Bayer matrix: below 16 * opacity a pixel is kept; at 0.5 that's a checkerboard. */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Fakes translucency with an ordered dither, dropping pixels until about `opacity` of them are
 * left. `phase` shifts the pattern sideways, so consecutive frames shimmer. Pixels in the
 * `glow` ramps fade half as fast: a 50% ghost keeps solid eyes, and they go last when it fades.
 */
export function dither(f: IndexedFrame, opacity: number, phase: number, glow: readonly number[] = []): IndexedFrame {
  if (opacity >= 1) return f;
  const data = new Uint8Array(f.data);
  // palette indices in the glowing ramps
  const glows = new Uint8Array(256);
  for (const ramp of glow) glows.fill(1, paletteIndex(ramp, 0), paletteIndex(ramp, SHADES));
  for (let y = 0; y < f.height; y++) {
    for (let x = 0; x < f.width; x++) {
      const i = y * f.width + x;
      const v = f.data[i];
      if (v === 0) continue;
      const a = glows[v] ? 2 * opacity : opacity;
      if (BAYER4[(y % 4) * 4 + ((x + phase) % 4)] + 0.5 >= 16 * a) data[i] = 0;
    }
  }
  return { ...f, data };
}

export function mirrorFrame(f: IndexedFrame): IndexedFrame {
  const data = new Uint8Array(f.data.length);
  for (let y = 0; y < f.height; y++) {
    for (let x = 0; x < f.width; x++) {
      data[y * f.width + x] = f.data[y * f.width + (f.width - 1 - x)];
    }
  }
  return { ...f, data };
}

/** What fills the transparent pixels of a portrait; the team's darkest shade, so the unit stands out. */
export const PORTRAIT_FILL: Record<PortraitBackground, number> = {
  none: 0,
  dark: paletteIndex(rampIndex('dark'), 1),
  team: paletteIndex(rampIndex('team'), 0),
};
/** The bevel: lit along the top and left, in shadow along the bottom and right. */
export const BEVEL_LIGHT = paletteIndex(rampIndex('steel'), 2);
export const BEVEL_DARK = paletteIndex(rampIndex('steel'), 0);

/** A portrait's background behind the unit, and a 1 px bevel drawn over its edge pixels. */
export function framePortrait(f: IndexedFrame, background: PortraitBackground, border: boolean): IndexedFrame {
  const fill = PORTRAIT_FILL[background];
  const data = f.data.map((v) => v || fill);
  if (border) {
    const { width: w, height: h } = f;
    for (let x = 0; x < w; x++) {
      data[x] = BEVEL_LIGHT;
      data[(h - 1) * w + x] = BEVEL_DARK;
    }
    for (let y = 0; y < h; y++) {
      data[y * w] = BEVEL_LIGHT;
      data[y * w + w - 1] = BEVEL_DARK;
    }
  }
  return { ...f, data };
}
