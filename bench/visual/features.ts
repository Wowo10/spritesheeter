// Feature-aware sampling and holding between frames, against the defaults: from the captured
// samples of UNITS and FEATURE_UNITS, writes features.md (quality) and features/<unit>-<row>.png
// (every frame in each mode), and logs what each mode costs (timings vary, so they aren't written).
import { mkdirSync, writeFileSync } from 'node:fs';
import { COMPARISONS, featureContinuity, rowStats, type RowStats } from '../../src/render/diagnostics';
import { sampleFrame, shadeSequence, type FrameSamples, type PostprocessSettings } from '../../src/render/postprocess';
import { GLOW_RAMPS } from '../../src/render/spriteRenderer';
import { sheet } from './render';
import { DIRS, FEATURE_UNITS, loadUnit, UNITS, type Config } from './lib';

const CONFIGS: Config[] = [
  ...COMPARISONS.materials,
  { name: 'classic + held coverage', downsample: 'ridge', outline: 'gapBlack', materials: 'classic', temporal: 'coverage' },
  { name: 'classic + held both', downsample: 'ridge', outline: 'gapBlack', materials: 'classic', temporal: 'coverage+shade' },
];

const STATS: [keyof RowStats, string][] = [
  ['drawn', 'drawn px'],
  ['lone', 'px alone in their ramp'],
  ['features', 'essential details'],
  ['featuresMissing', 'of them not shown'],
  ['featuresLost', 'lost since the frame before'],
  ['featuresBlinking', 'blinking since the frame before'],
  ['changed', 'px changing per frame'],
  ['disappeared', 'px disappearing per frame'],
];

export async function features(outDir: string, log = console.error): Promise<void> {
  const units = [...UNITS, ...FEATURE_UNITS].map((u) => loadUnit(outDir, u.name));
  const out = ['# Feature-aware sampling and holding between frames', '', `Per frame, averaged over ${units.length} units, all rows and directions (Ridge + Gap Black).`, '', `| | ${CONFIGS.map((c) => c.name).join(' | ')} |`, `|---|${CONFIGS.map(() => '---').join('|')}|`];
  const rows = units.flatMap((u) => u.rows.flatMap((r) => DIRS.map((d) => ({ u, r, d, frames: r.frames[d] }))));
  const settings = CONFIGS.map((c) => (sprite: PostprocessSettings): PostprocessSettings => ({ ...sprite, pinholes: 'fill', ...c }));
  const stats = settings.map((s) => rows.map(({ u, r, frames }) => rowStats(frames, r.loop, s(u.sprite), GLOW_RAMPS)));
  for (const [key, label] of STATS) out.push(`| ${label} | ${stats.map((st) => (st.reduce((n, x) => n + x[key], 0) / st.length).toFixed(3)).join(' | ')} |`);

  out.push('', '## Essential details per unit', '', 'Not shown / counted in every frame, and times drawn differently from one frame to the next.', '', `| unit | ${CONFIGS.slice(0, 3).map((c) => c.name).join(' | ')} |`, '|---|---|---|---|');
  for (const u of units) {
    const cells = settings.slice(0, 3).map((s) => {
      const c = rows.filter((x) => x.u === u).map(({ r, frames }) => featureContinuity(frames, r.loop, s(u.sprite)));
      const sum = (k: 'missing' | 'features' | 'blinks') => c.reduce((n, x) => n + x[k], 0);
      return sum('features') ? `${sum('missing')}/${sum('features')}, blinks ${sum('blinks')}×` : '–';
    });
    out.push(`| ${u.name} | ${cells.join(' | ')} |`);
  }
  writeFileSync(`${outDir}/features.md`, out.join('\n') + '\n');

  mkdirSync(`${outDir}/features`, { recursive: true });
  for (const u of units) for (const r of u.rows) await sheet(u, r.name, 'grass', `${outDir}/features/${u.name}-${r.name}.png`, 'red', CONFIGS.slice(0, 4));
  log('  features.md, features/');
  timings(rows.map(({ u, r, frames }) => ({ sprite: u.sprite, loop: r.loop, frames })), settings, log);
}

/** Median ms per frame of gathering, and of shading in each configuration, interleaved so a busy moment hits them all. */
function timings(rows: { sprite: PostprocessSettings; loop: boolean; frames: FrameSamples[] }[], settings: ((s: PostprocessSettings) => PostprocessSettings)[], log: (s: string) => void): void {
  const frames = rows.reduce((n, r) => n + r.frames.length, 0);
  const times: number[][] = settings.map(() => []);
  for (let round = 0; round < 6; round++) {
    settings.forEach((s, k) => {
      const t0 = performance.now();
      for (const r of rows) shadeSequence(r.frames, s(r.sprite), r.loop, GLOW_RAMPS);
      if (round > 0) times[k].push((performance.now() - t0) / frames);
    });
  }
  const median = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
  log(`shading, ms per frame (median of 5 over ${frames} frames):`);
  settings.forEach((_, k) => log(`  ${CONFIGS[k].name.padEnd(26)}${median(times[k]).toFixed(4)}`));
  for (const size of [32, 64, 128]) {
    const ss = 8;
    const n = size * ss;
    const buf = new Uint8Array(n * n * 4);
    // a disc of 8 ramps in patches, part of it marked essential
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - n / 2, y - n / 2) < n * 0.35) buf.set([4 * (1 + (((x >> 4) + (y >> 3)) % 8)), (x * 7 + y * 3) & 255, 128, x % 40 < 4 ? 128 : 255], (y * n + x) * 4);
    const t: number[] = [];
    for (let round = 0; round < 40; round++) {
      const t0 = performance.now();
      sampleFrame(buf, size, size, ss, 4);
      if (round > 9) t.push(performance.now() - t0);
    }
    log(`gathering a ${size} px frame: ${median(t).toFixed(3)} ms`);
  }
}
