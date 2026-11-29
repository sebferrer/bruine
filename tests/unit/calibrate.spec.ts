import { test } from '@playwright/test';
import { CATALOG, kWeightedLoudness, peak, REFERENCE_LOUDNESS, Rng, rms, NOISE_COLORS } from '../../src/dsp';

/**
 * Outil, pas un test : mesure la sonie brute de chaque variante et propose la valeur de `norm`
 * à reporter dans src/dsp/catalog.ts. Lancer avec CALIBRATE=1 npx playwright test calibrate --project=unit
 */
test('calibrage des variantes', () => {
  test.skip(!process.env['CALIBRATE'], 'outil de calibrage');
  const sr = 48000;
  const n = sr * 20;
  const lines: string[] = [];
  for (const color of NOISE_COLORS) {
    for (const v of CATALOG[color].variants) {
      const buf = new Float32Array(n);
      const gen = v.create(new Rng(1234), sr);
      for (let i = 0; i < n; i += 128) gen.fill(buf.subarray(i, i + 128), Math.min(128, n - i));
      const loud = kWeightedLoudness(buf);
      const norm = Math.pow(10, (REFERENCE_LOUDNESS - loud) / 20);
      const scaled = buf.map((x) => x * norm);
      lines.push(
        `${color}/${v.id}: brut ${loud.toFixed(2)} LUFS → norm ${norm.toPrecision(4)} ` +
          `(rms ${(20 * Math.log10(rms(scaled))).toFixed(1)} dBFS, crête ${(20 * Math.log10(peak(scaled))).toFixed(1)} dBFS)`,
      );
    }
  }
  console.log(lines.join('\n'));
});
