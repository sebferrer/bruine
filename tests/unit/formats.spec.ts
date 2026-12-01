import { expect, test } from '@playwright/test';
import { parseBackup, sanitizeLayers } from '../../src/app/core/mix-format';
import { decodeMix, encodeMix } from '../../src/app/core/share-link';
import { AMBIANCES } from '../../src/app/core/sounds';
import { LayerSpec } from '../../src/dsp';

test('every ambiance survives a trip through a share link, in a short link', async () => {
  for (const a of AMBIANCES) {
    const code = await encodeMix({ name: a.id, layers: a.layers });
    expect(code.length, a.id).toBeLessThan(260);
    const back = await decodeMix(code);
    expect(back?.name).toBe(a.id);
    expect(normal(back!.layers), a.id).toEqual(normal(a.layers));
  }
});

/** Ce que le lien garde d'une couche : valeurs par défaut explicites, nombres arrondis. */
function normal(layers: LayerSpec[]) {
  const filter = (f: LayerSpec['lowpass']) => (f?.on ? { on: true, freq: Math.round(f.freq), mode: f.mode ?? 'svf' } : undefined);
  return sanitizeLayers(layers)!.map((l) => ({
    tilt: 0,
    width: 1,
    swell: 0,
    ...l,
    gain: Math.round(l.gain * 100) / 100,
    lowpass: filter(l.lowpass),
    highpass: filter(l.highpass),
  }));
}

test('a broken or hostile link gives nothing, never an exception', async () => {
  for (const code of ['', '1', '1abc', '0' + btoa('[1,2]'), '9xyz', '0' + btoa('["x",[[99,0,1]]]'), 'x'.repeat(9000)]) {
    expect(await decodeMix(code)).toBeNull();
  }
  // Des valeurs hors limites sont ramenées dans les bornes
  const code = '0' + Buffer.from(JSON.stringify(['loud', [[0, 0, 50, [999999, 0], 0, 40]]])).toString('base64url');
  const mix = await decodeMix(code);
  expect(mix?.layers[0].gain).toBe(1);
  expect(mix?.layers[0].lowpass?.freq).toBe(20000);
  expect(mix?.layers[0].tilt).toBe(6);
});

test('a backup is cleaned on import', () => {
  expect(parseBackup('not json')).toBeNull();
  expect(parseBackup('{"app":"other"}')).toBeNull();
  const parsed = parseBackup(
    JSON.stringify({
      app: 'bruine',
      kind: 'backup',
      version: 1,
      mixes: [
        { id: 'ok', name: 'a'.repeat(100), layers: [{ source: { kind: 'noise', color: 'pink', variant: 'nope' }, gain: 0.5, width: -3 }] },
        { id: '../evil', name: 'x', layers: [{ source: { kind: 'noise', color: 'pink', variant: 'kellet' }, gain: 1 }] },
      ],
      favorites: ['couleur-pink', 42, '<script>'],
    }),
  );
  expect(parsed?.mixes.map((m) => m.id)).toEqual(['ok']);
  expect(parsed?.mixes[0].name).toHaveLength(40);
  expect(parsed?.mixes[0].layers[0].source).toEqual({ kind: 'noise', color: 'pink', variant: 'kellet' });
  expect(parsed?.mixes[0].layers[0].width).toBe(0);
  expect(parsed?.favorites).toEqual(['couleur-pink']);
});
