/**
 * Ridge-preserving coverage: which pixels of a frame are opaque, deciding thin parts as a whole
 * instead of pixel by pixel. A fixed coverage threshold draws a part about a pixel wide 1 or 2
 * pixels wide, and a narrower one 1 or 0, depending on where it falls between pixels, so thin
 * weapons, limbs and shafts blink and swell as they move. Here a thin part is drawn exactly one
 * pixel across wherever it falls; everything else keeps the threshold.
 *
 * Along each row, a run of covered pixels whose coverage adds up to under THIN pixels is a thin
 * part's cross-section if a run of the row above or below that touches it is thin too (so the
 * part goes on: a lone speck, or the partly covered last row of a thick part, isn't one). Such a
 * run draws one pixel, its most covered (the first on a tie), if it adds up to at least half the
 * coverage threshold, and none otherwise. Columns likewise. A pixel in a thin cross-section both
 * ways (a part at about 45°) is drawn if it's picked either way.
 */
import type { FrameSamples } from './postprocess';

/** Cross-sections under this many pixels' worth of coverage are drawn one pixel wide. */
export const THIN = 1.5;

/** Per pixel, along one axis: whether its run is a thin part's cross-section, and whether it's the pixel that run draws. */
export interface AxisRuns {
  thin: Uint8Array;
  pick: Uint8Array;
}

/**
 * Runs of covered pixels along one axis. `at(line, k)` is the pixel index of the k-th pixel of
 * a line (a row or a column), `lines` lines of `length` pixels. Pixels drawn in `prev`, the frame
 * before, count as `band` samples better covered, so a run near a tie keeps drawing the same one.
 */
function axisRuns(covered: Uint8Array, lines: number, length: number, at: (line: number, k: number) => number, thinMax: number, pickMin: number, prev?: Uint8Array, band = 0): AxisRuns {
  const n = covered.length;
  // each pixel's run, and per run its line, extent, coverage and most covered pixel
  const runOf = new Int32Array(n).fill(-1);
  const line: number[] = [];
  const start: number[] = [];
  const end: number[] = [];
  const mass: number[] = [];
  const best: number[] = [];
  const held: boolean[] = [];
  const weight = (i: number) => covered[i] + (prev?.[i] ? band : 0);
  for (let l = 0; l < lines; l++) {
    for (let k = 0; k < length; k++) {
      const i = at(l, k);
      if (covered[i] === 0) continue;
      let r = k > 0 ? runOf[at(l, k - 1)] : -1;
      if (r < 0) {
        r = line.length;
        line.push(l);
        start.push(k);
        end.push(k);
        mass.push(0);
        best.push(i);
        held.push(false);
      }
      runOf[i] = r;
      end[r] = k;
      mass[r] += covered[i];
      if (prev?.[i]) held[r] = true;
      if (weight(i) > weight(best[r])) best[r] = i;
    }
  }
  // a run goes on into a neighbouring line if a thin run there touches it, diagonally included
  const thinRun = mass.map((m) => m < thinMax);
  const continues = (r: number, l: number): boolean => {
    if (l < 0 || l >= lines) return false;
    for (let k = Math.max(0, start[r] - 1); k <= Math.min(length - 1, end[r] + 1); k++) {
      const o = runOf[at(l, k)];
      if (o >= 0 && thinRun[o]) return true;
    }
    return false;
  };
  const thin = new Uint8Array(n);
  const pick = new Uint8Array(n);
  for (let r = 0; r < line.length; r++) {
    if (!thinRun[r] || !(continues(r, line[r] - 1) || continues(r, line[r] + 1))) continue;
    for (let k = start[r]; k <= end[r]; k++) thin[at(line[r], k)] = 1;
    if (mass[r] + (held[r] ? band : 0) >= pickMin) pick[best[r]] = 1;
  }
  return { thin, pick };
}

/** The samples a pixel needs, moved by `band` toward what it was in the frame before (undefined: there's none). */
export function heldMin(min: number, band: number, was: number | undefined): number {
  return was === undefined ? min : was ? Math.max(1, min - band) : min + band;
}

/** The thin cross-sections of what `covered` counts, along rows and along columns, and the pixel each draws; see above. */
export function thinRuns(covered: Uint8Array, w: number, h: number, ss: number, pickMin: number, prev?: Uint8Array, band = 0): { rows: AxisRuns; cols: AxisRuns } {
  const thinMax = THIN * ss * ss;
  return {
    rows: axisRuns(covered, h, w, (y, x) => y * w + x, thinMax, pickMin, prev, band),
    cols: axisRuns(covered, w, h, (x, y) => y * w + x, thinMax, pickMin, prev, band),
  };
}

/**
 * Which pixels are opaque (1) with ridge-preserving coverage, `min` the covered samples the
 * threshold takes; see above. With `prev`, the pixels drawn in the frame before, a pixel within
 * `band` samples of changing stays as it was.
 */
export function ridgeCoverage(f: Pick<FrameSamples, 'width' | 'height' | 'ss' | 'covered'>, min: number, prev?: Uint8Array, band = 0): Uint8Array {
  const { width: w, height: h, covered } = f;
  const { rows, cols } = thinRuns(covered, w, h, f.ss, Math.max(1, min / 2), prev, band);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) {
    if (covered[i] === 0) continue;
    const across = rows.thin[i] || cols.thin[i];
    out[i] = across ? rows.pick[i] | cols.pick[i] : covered[i] >= heldMin(min, band, prev?.[i]) ? 1 : 0;
  }
  return out;
}
