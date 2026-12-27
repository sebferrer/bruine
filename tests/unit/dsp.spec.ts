import { expect, test } from '@playwright/test';
import {
  butterworthHighpass4,
  CATALOG,
  Engine,
  EngineEvent,
  equalLoudnessDb,
  FILTER_MODES,
  FilterMode,
  findVariant,
  Generator,
  kWeightedLoudness,
  LayerSpec,
  LOUDNESS_CEILING,
  NoiseColor,
  onePoleCutoff,
  peak,
  REFERENCE_LOUDNESS,
  Rng,
  Scene,
  spectralSlope,
  Tilt,
  TREBLE_CEILING,
  TREBLE_FROM,
  VossMcCartney,
  welch,
  WhiteUniform,
} from '../../src/dsp';
import { AMBIANCES } from '../../src/app/core/sounds';

const SR = 48000;

function renderGenerator(gen: Generator, seconds: number, block = 128): Float32Array {
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  const tmp = new Float32Array(block);
  for (let i = 0; i < n; i += block) {
    const m = Math.min(block, n - i);
    gen.fill(tmp, m);
    out.set(tmp.subarray(0, m), i);
  }
  return out;
}

function renderEngine(engine: Engine, frames: number, blockSizes: number[] | number): [Float32Array, Float32Array] {
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  let done = 0;
  let k = 0;
  while (done < frames) {
    const size = Array.isArray(blockSizes) ? blockSizes[k++ % blockSizes.length] : blockSizes;
    const m = Math.min(size, frames - done);
    const l = new Float32Array(m);
    const r = new Float32Array(m);
    engine.render(l, r, m);
    left.set(l, done);
    right.set(r, done);
    done += m;
  }
  return [left, right];
}

const EXPECTED_SLOPE: Record<'white' | 'pink' | 'brown' | 'blue' | 'violet', number> = {
  white: 0,
  pink: -3,
  brown: -6,
  blue: 3,
  violet: 6,
};

test.describe('pente spectrale de chaque couleur (50 Hz à 10 kHz, ±0,5 dB/octave)', () => {
  for (const color of Object.keys(EXPECTED_SLOPE) as (keyof typeof EXPECTED_SLOPE)[]) {
    for (const variant of CATALOG[color].variants) {
      test(`${color} / ${variant.id}`, () => {
        const signal = renderGenerator(variant.create(new Rng(42), SR), 30);
        const slope = spectralSlope(welch(signal, 8192), SR, 50, 10000);
        const tolerance = variant.id === 'walk' ? 1 : 0.5;
        expect(Math.abs(slope - EXPECTED_SLOPE[color]), `pente mesurée ${slope.toFixed(2)} dB/oct`).toBeLessThan(
          tolerance,
        );
      });
    }
  }

  test('le rose de Paul Kellet garde sa pente à 44,1 et à 96 kHz', () => {
    for (const sr of [44100, 96000]) {
      const gen = findVariant('pink', 'kellet').create(new Rng(7), sr);
      const n = sr * 20;
      const buf = new Float32Array(n);
      for (let i = 0; i < n; i += 128) gen.fill(buf.subarray(i), Math.min(128, n - i));
      const slope = spectralSlope(welch(buf, 8192), sr, 50, 10000);
      expect(Math.abs(slope + 3), `${sr} Hz : ${slope.toFixed(2)}`).toBeLessThan(0.5);
    }
  });

  test('le gris relève les graves et creuse vers 3-4 kHz', () => {
    for (const variant of CATALOG.grey.variants) {
      const psd = welch(renderGenerator(variant.create(new Rng(3), SR), 20), 8192);
      const band = (f: number) => {
        const k = Math.round((f / SR) * 8192);
        let s = 0;
        for (let i = k - 20; i <= k + 20; i++) s += psd[i];
        return 10 * Math.log10(s);
      };
      expect(band(200) - band(1000), variant.id).toBeGreaterThan(6);
      expect(band(3500) - band(1000), variant.id).toBeLessThan(0);
    }
  });
});

test('courbe ISO 226 : 40 dB à 1 kHz, ~99,9 dB à 20 Hz pour 40 phones', () => {
  expect(equalLoudnessDb(1000, 40)).toBeCloseTo(40, 0);
  expect(equalLoudnessDb(20, 40)).toBeCloseTo(99.85, 0);
});

test("passe-bas à un pôle : a = 0,8 à 44,1 kHz coupe vers 1,6 kHz, comme dans l'article", () => {
  const fc = onePoleCutoff(0.8, 44100);
  expect(fc).toBeGreaterThan(1500);
  expect(fc).toBeLessThan(1650);
});

test('la pente réglable donne la pente demandée sur du blanc', () => {
  for (const target of [-3, -1.5, 2]) {
    const tilt = new Tilt(SR);
    tilt.setSlope(target);
    const signal = renderGenerator(new WhiteUniform(new Rng(11)), 20);
    tilt.process(signal, signal.length);
    const slope = spectralSlope(welch(signal, 8192), SR, 50, 10000);
    expect(Math.abs(slope - target), `${target} → ${slope.toFixed(2)}`).toBeLessThan(0.5);
  }
});

test('Voss-McCartney : couper les rangées lentes retire des graves', () => {
  const full = new VossMcCartney(new Rng(5));
  const cut = new VossMcCartney(new Rng(5));
  // Ne garder que les rangées 0 à 3 (les plus rapides)
  cut.setMask(0x000f);
  const psdFull = welch(renderGenerator(full, 10), 8192);
  const psdCut = welch(renderGenerator(cut, 10), 8192);
  const low = (psd: Float64Array) => psd.slice(2, 12).reduce((a, b) => a + b, 0);
  expect(low(psdCut)).toBeLessThan(low(psdFull) * 0.2);
});

/** Une scène qui sollicite tout : variantes, filtres lissés, pente, houle, largeur, inversion. */
function busyScene(): Scene {
  const layers: LayerSpec[] = [
    { id: 'a', source: { kind: 'noise', color: 'pink', variant: 'voss' }, gain: 0.8, lowpass: { on: true, freq: 3000, mode: 'svf12' } },
    { id: 'b', source: { kind: 'noise', color: 'brown', variant: 'leaky' }, gain: 0.6, highpass: { on: true, freq: 60, mode: 'onepole' }, swell: 0.7 },
    { id: 'c', source: { kind: 'noise', color: 'grey', variant: 'iso226' }, gain: 0.4, tilt: -1.5, width: 0.3 },
    { id: 'd', source: { kind: 'noise', color: 'white', variant: 'gauss' }, gain: 0.3, invert: true, hold: 8000 },
    { id: 'e', source: { kind: 'noise', color: 'blue', variant: 'fft' }, gain: 0.3, lowpass: { on: true, freq: 900, mode: 'onepole' } },
    { id: 'f', source: { kind: 'tone', freq: 440 }, gain: 0.2 },
    { id: 'g', source: { kind: 'noise', color: 'velvet', variant: 'drops', velvetDensity: 500 }, gain: 0.5, width: 0.6, highpass: { on: true, freq: 300, mode: 'svf12' } },
    { id: 'h', source: { kind: 'noise', color: 'velvet', variant: 'purr' }, gain: 0.5, width: 0.4 },
  ];
  return { layers, master: { gain: 0.9, lowpass: { on: true, freq: 12000 }, highpass: { on: true, freq: 30 } } };
}

test('invariance à la taille de bloc : 128, un seul bloc, ou des tailles au hasard donnent les mêmes échantillons', () => {
  const frames = SR * 3;
  const make = () => {
    const e = new Engine(SR, 99);
    e.setScene(busyScene());
    e.play(200);
    return e;
  };
  const [l128, r128] = renderEngine(make(), frames, 128);
  const [lAll, rAll] = renderEngine(make(), frames, frames);
  const [lOdd, rOdd] = renderEngine(make(), frames, [1, 7, 128, 333, 5, 1024, 64, 31]);
  expect(peak(l128)).toBeGreaterThan(0.01);
  for (const [a, b] of [
    [l128, lAll],
    [r128, rAll],
    [l128, lOdd],
    [r128, rOdd],
  ]) {
    let firstDiff = -1;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        firstDiff = i;
        break;
      }
    }
    expect(firstDiff, `premier écart à l'échantillon ${firstDiff}`).toBe(-1);
  }
});

test('pas de saturation, même avec six couches poussées au maximum', () => {
  const e = new Engine(SR, 1);
  const scene = busyScene();
  scene.layers.forEach((l) => (l.gain = 2));
  scene.master.gain = 2;
  e.setScene(scene);
  e.play(10);
  const [l, r] = renderEngine(e, SR * 5, 128);
  expect(peak(l)).toBeLessThanOrEqual(1);
  expect(peak(r)).toBeLessThanOrEqual(1);
  expect(l.every(Number.isFinite) && r.every(Number.isFinite)).toBe(true);
});

test.describe('à réglage égal, toutes les variantes sont calibrées à la même sonie (±1,5 LU, avant le plafond de sécurité)', () => {
  for (const color of Object.keys(CATALOG) as NoiseColor[]) {
    for (const variant of CATALOG[color].variants) {
      // La marche bornée et le ronronnement sont laissés plus bas exprès (voir le catalogue)
      if (variant.id === 'walk' || variant.id === 'purr') continue;
      test(`${color} / ${variant.id}`, () => {
        const e = new Engine(SR, 4);
        e.setScene({ layers: [{ id: 'x', source: { kind: 'noise', color, variant: variant.id }, gain: 1 }], master: { gain: 1 } });
        e.play(1);
        const [l] = renderEngine(e, SR * 10, 128);
        // Pour un bruit stable, le plafond est un gain fixe : on le retire pour lire le calibrage
        const loud = kWeightedLoudness(l) - 20 * Math.log10(e.safetyGain);
        expect(Math.abs(loud - REFERENCE_LOUDNESS), `${loud.toFixed(2)} LUFS`).toBeLessThan(1.5);
      });
    }
  }
});

test('minuterie : fondu puis silence, et un événement « ended »', () => {
  const e = new Engine(SR, 2);
  const events: EngineEvent[] = [];
  e.onEvent = (ev) => events.push(ev);
  e.setScene({ layers: [{ id: 'p', source: { kind: 'noise', color: 'pink', variant: 'kellet' }, gain: 1 }], master: { gain: 1 } });
  e.play(10);
  e.setSleepTimer(4, 2);
  const [l] = renderEngine(e, SR * 5, 128);
  const window = (from: number, to: number) => peak(l.subarray(Math.round(from * SR), Math.round(to * SR)));
  expect(window(0.5, 1.5)).toBeGreaterThan(0.05);
  expect(window(3.0, 3.5)).toBeLessThan(window(0.5, 1.5));
  expect(window(4.01, 5)).toBe(0);
  expect(events.some((ev) => ev.type === 'ended')).toBe(true);
});

test('pause : le son s\'éteint en fondu et le moteur le signale', () => {
  const e = new Engine(SR, 2);
  const events: EngineEvent[] = [];
  e.onEvent = (ev) => events.push(ev);
  e.setScene({ layers: [{ id: 'p', source: { kind: 'noise', color: 'white', variant: 'uniform' }, gain: 1 }], master: { gain: 1 } });
  e.play(10);
  renderEngine(e, SR, 128);
  e.pause(300);
  const [l] = renderEngine(e, SR, 128);
  expect(peak(l.subarray(0, 64))).toBeGreaterThan(0.01);
  expect(peak(l.subarray(SR * 0.31))).toBe(0);
  expect(events.at(-1)?.type).toBe('paused');
});

test("changer de variante en cours de lecture ne fait pas de trou ni de pic", () => {
  const e = new Engine(SR, 8);
  const spec = (variant: string): Scene => ({
    layers: [{ id: 'p', source: { kind: 'noise', color: 'pink', variant }, gain: 1 }],
    master: { gain: 1 },
  });
  e.setScene(spec('kellet'));
  e.play(10);
  renderEngine(e, SR, 128);
  e.setScene(spec('voss'));
  const [l] = renderEngine(e, SR / 2, 128);
  // Fenêtres de 10 ms : le niveau ne doit ni tomber à zéro ni exploser pendant le fondu
  for (let start = 0; start + 480 <= l.length; start += 480) {
    const p = peak(l.subarray(start, start + 480));
    expect(p).toBeGreaterThan(0.005);
    expect(p).toBeLessThan(0.9);
  }
});

test('deux couches de même graine, dont une inversée, s\'annulent', () => {
  const e = new Engine(SR, 3);
  const base: LayerSpec = { id: 'a', source: { kind: 'noise', color: 'pink', variant: 'kellet' }, gain: 1, seed: 1234 };
  e.setScene({ layers: [base, { ...base, id: 'b', invert: true }], master: { gain: 1 } });
  e.play(10);
  const [l] = renderEngine(e, SR, 128);
  expect(peak(l)).toBeLessThan(1e-6);
});

test.describe('couleurs supplémentaires (Wikipédia, « Colors of noise »)', () => {
  test('noir : 1/f³, environ -9 dB par octave', () => {
    const signal = renderGenerator(findVariant('black', 'fft').create(new Rng(12), SR), 30);
    const slope = spectralSlope(welch(signal, 8192), SR, 50, 5000);
    expect(Math.abs(slope + 9), `${slope.toFixed(2)} dB/oct`).toBeLessThan(0.7);
  });

  test('vert : un rose avec une bosse vers 500 Hz', () => {
    const psd = welch(renderGenerator(findVariant('green', 'fft').create(new Rng(13), SR), 20), 8192);
    const pinkPsd = welch(renderGenerator(findVariant('pink', 'fft').create(new Rng(13), SR), 20), 8192);
    const band = (p: Float64Array, f: number) => {
      const k = Math.round((f / SR) * 8192);
      let s = 0;
      for (let i = k - 10; i <= k + 10; i++) s += p[i];
      return 10 * Math.log10(s);
    };
    // Par rapport au rose, 500 Hz ressort nettement plus que 4 kHz
    const lift500 = band(psd, 500) - band(pinkPsd, 500);
    const lift4k = band(psd, 4000) - band(pinkPsd, 4000);
    expect(lift500 - lift4k).toBeGreaterThan(6);
  });

  test('velours : spectre plat, et même sonie quelle que soit la densité', () => {
    const signal = renderGenerator(findVariant('velvet', 'sparse').create(new Rng(14), SR), 30);
    const slope = spectralSlope(welch(signal, 8192), SR, 50, 10000);
    expect(Math.abs(slope), `${slope.toFixed(2)} dB/oct`).toBeLessThan(0.5);
    const loudnessAt = (density: number) => {
      const e = new Engine(SR, 4);
      e.setScene({
        layers: [{ id: 'v', source: { kind: 'noise', color: 'velvet', variant: 'sparse', velvetDensity: density }, gain: 1 }],
        master: { gain: 1 },
      });
      e.play(1);
      return kWeightedLoudness(renderEngine(e, SR * 10, 128)[0]);
    };
    expect(Math.abs(loudnessAt(300) - loudnessAt(2000))).toBeLessThan(1.5);
  });
});

test.describe('pente des filtres : nette (24 dB/octave), moyenne (12), progressive (6)', () => {
  const EXPECTED: Record<FilterMode, number> = { svf: 24, svf12: 12, onepole: 6 };
  const whiteThrough = (filter: Partial<LayerSpec>) => {
    const e = new Engine(SR, 5);
    e.setScene({ layers: [{ id: 'w', source: { kind: 'noise', color: 'white', variant: 'uniform' }, gain: 1, ...filter }], master: { gain: 1 } });
    e.play(1);
    return welch(renderEngine(e, SR * 10, 128)[0], 8192);
  };
  for (const mode of FILTER_MODES) {
    test(`${mode} : ${EXPECTED[mode]} dB par octave, en passe-bas comme en passe-haut`, () => {
      // Bien au-delà de la coupure, la pente du spectre est celle du filtre
      const low = spectralSlope(whiteThrough({ lowpass: { on: true, freq: 300, mode } }), SR, 1500, 6000);
      const high = spectralSlope(whiteThrough({ highpass: { on: true, freq: 3000, mode } }), SR, 250, 1000);
      expect(Math.abs(low + EXPECTED[mode]), `passe-bas : ${low.toFixed(2)} dB/oct`).toBeLessThan(1.5);
      expect(Math.abs(high - EXPECTED[mode]), `passe-haut : ${high.toFixed(2)} dB/oct`).toBeLessThan(1.5);
    });
  }
});

test("changer la pente d'un filtre en cours de lecture ne fait pas de clic", () => {
  // Un passe-bas très bas donne un signal lisse : la moindre remise à zéro d'un filtre ferait un saut
  const scene = (mode: FilterMode): Scene => ({
    layers: [{ id: 'w', source: { kind: 'noise', color: 'white', variant: 'uniform' }, gain: 1, lowpass: { on: true, freq: 150, mode } }],
    master: { gain: 1 },
  });
  const jump = (x: Float32Array) => {
    let m = 0;
    for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
    return m;
  };
  const e = new Engine(SR, 6);
  e.setScene(scene('svf'));
  e.play(1);
  let [before] = renderEngine(e, SR, 128);
  for (const next of ['svf12', 'onepole', 'svf'] as FilterMode[]) {
    e.setScene(scene(next));
    const [after] = renderEngine(e, SR / 2, 128);
    // Pendant le fondu, on entend l'ancien filtre puis le nouveau : la référence est le plus rugueux des deux
    const steady = Math.max(jump(before.subarray(before.length / 2)), jump(after.subarray(SR / 5)));
    // Le dernier échantillon d'avant compte : c'est là qu'une remise à zéro ferait son saut
    const across = Float32Array.of(before[before.length - 1], ...after.subarray(0, SR / 10));
    expect(jump(across), `vers ${next}`).toBeLessThan(2 * steady);
    before = after;
  }
});

test('changer de pente et jouer des gouttes : le rendu ne dépend toujours pas de la taille des blocs', () => {
  const scene = (mode: FilterMode): Scene => ({
    layers: [
      { id: 'g', source: { kind: 'noise', color: 'velvet', variant: 'drops', velvetDensity: 800 }, gain: 0.8, width: 0.7, lowpass: { on: true, freq: 5000, mode } },
      { id: 'p', source: { kind: 'noise', color: 'pink', variant: 'kellet' }, gain: 0.5, highpass: { on: true, freq: 200, mode } },
    ],
    master: { gain: 1 },
  });
  const run = (blocks: number[] | number) => {
    const e = new Engine(SR, 21);
    e.setScene(scene('svf'));
    e.play(50);
    const [a] = renderEngine(e, SR, blocks);
    e.setScene(scene('svf12'));
    const [b] = renderEngine(e, SR / 2, blocks);
    e.setScene(scene('onepole'));
    const [c] = renderEngine(e, SR / 2, blocks);
    return [...a, ...b, ...c];
  };
  const ref = run(128);
  const odd = run([1, 7, 128, 333, 5, 1024, 64, 31]);
  expect(peak(Float32Array.from(ref))).toBeGreaterThan(0.01);
  expect(odd.findIndex((v, i) => v !== ref[i])).toBe(-1);
});

test.describe('gouttes de pluie', () => {
  const render = (variant: string, density: number, width = 1) => {
    const e = new Engine(SR, 8);
    e.setScene({ layers: [{ id: 'g', source: { kind: 'noise', color: 'velvet', variant, velvetDensity: density }, gain: 1, width }], master: { gain: 1 } });
    e.play(1);
    return renderEngine(e, SR * 20, 128);
  };
  /** Énergie par fenêtre de 50 ms. */
  const windows = (x: Float32Array) => {
    const out: number[] = [];
    for (let i = 0; i + 2400 <= x.length; i += 2400) {
      let s = 0;
      for (let j = i; j < i + 2400; j++) s += x[j] * x[j];
      out.push(s);
    }
    return out;
  };
  const cv = (v: number[]) => {
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) / m;
  };

  test("elles tombent au hasard et pas toutes pareilles, contrairement aux impulsions régulières du velours", () => {
    const [drops] = render('drops', 300);
    const [sparse] = render('sparse', 300);
    // Impulsions éparses : une par case de temps, toutes de même force, donc une énergie presque constante
    expect(cv(windows(drops))).toBeGreaterThan(3 * cv(windows(sparse)));
  });

  test('chacune a sa place entre la gauche et la droite ; à largeur nulle, tout est au centre', () => {
    const balance = (l: Float32Array, r: Float32Array) => {
      const wl = windows(l);
      const wr = windows(r);
      // Les fenêtres sans goutte ne disent rien de la place des gouttes
      const d = wl.flatMap((v, i) => (v > 1e-12 && wr[i] > 1e-12 ? [10 * Math.log10(v / wr[i])] : []));
      const m = d.reduce((a, b) => a + b, 0) / d.length;
      return Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / d.length);
    };
    const [l, r] = render('drops', 60, 1);
    expect(balance(l, r)).toBeGreaterThan(2);
    const [cl, cr] = render('drops', 60, 0);
    expect(balance(cl, cr)).toBeLessThan(0.01);
  });

  test('pas de saturation, même très clairsemées', () => {
    for (const density of [20, 300, 10000]) {
      const [l, r] = render('drops', density);
      expect(l.every(Number.isFinite) && r.every(Number.isFinite)).toBe(true);
      expect(Math.max(peak(l), peak(r))).toBeLessThanOrEqual(1);
    }
  });
});

test.describe('ambiances : même sonie (à 2 LU près), sans saturation', () => {
  for (const ambiance of AMBIANCES) {
    test(ambiance.id, () => {
      const e = new Engine(SR, 11);
      e.setScene({ layers: ambiance.layers, master: { gain: 1 } });
      e.play(1);
      // 30 s : la houle de certaines ambiances fait varier la sonie d'un moment à l'autre
      const [l, r] = renderEngine(e, SR * 31, 128);
      expect(l.every(Number.isFinite) && r.every(Number.isFinite)).toBe(true);
      expect(Math.max(peak(l), peak(r))).toBeLessThan(0.9);
      const loud = kWeightedLoudness(l.subarray(SR));
      expect(Math.abs(loud + 27), `${loud.toFixed(1)} LUFS`).toBeLessThan(2);
    });
  }
});

/** Niveau, par canal, de ce qui est au-dessus de TREBLE_FROM (dBFS), mesuré comme le plafond. */
function trebleLevel(x: Float32Array): number {
  const [a, b] = butterworthHighpass4(TREBLE_FROM, SR);
  let ms = 0;
  const skip = SR / 2;
  for (let i = 0; i < x.length; i++) {
    const y = b.process(a.process(x[i]));
    if (i >= skip) ms += y * y;
  }
  return 10 * Math.log10(ms / (x.length - skip));
}

/** Rend une scène et renvoie aussi le gain le plus bas appliqué par le plafond (après la mise en route). */
function renderWithCeiling(scene: Scene, seconds: number): { l: Float32Array; minGain: number } {
  const e = new Engine(SR, 21);
  e.setScene(scene);
  e.play(1);
  const frames = Math.round(seconds * SR);
  const out = new Float32Array(frames);
  const tmp = new Float32Array(128);
  const tmpR = new Float32Array(128);
  let minGain = 1;
  for (let i = 0; i < frames; i += 128) {
    const m = Math.min(128, frames - i);
    e.render(tmp.subarray(0, m), tmpR.subarray(0, m), m);
    out.set(tmp.subarray(0, m), i);
    if (i >= SR) minGain = Math.min(minGain, e.safetyGain);
  }
  return { l: out, minGain };
}

const color = (c: NoiseColor, gain = 1): LayerSpec => ({ id: c, source: { kind: 'noise', color: c, variant: CATALOG[c].variants[0].id }, gain });

test.describe('plafond de sécurité', () => {
  test('les bruits aigus (blanc, gris, bleu, violet, velours) sont baissés sous le plafond des aigus', () => {
    for (const c of ['white', 'grey', 'blue', 'violet', 'velvet'] as const) {
      const { l } = renderWithCeiling({ layers: [color(c)], master: { gain: 1 } }, 8);
      const treble = trebleLevel(l.subarray(SR * 2));
      const loud = kWeightedLoudness(l.subarray(SR * 2));
      expect(treble, `${c} : aigus à ${treble.toFixed(1)} dBFS`).toBeLessThan(TREBLE_CEILING + 0.5);
      // Au moins 4 dB plus bas qu'avant : au niveau des ambiances
      expect(loud, `${c} : ${loud.toFixed(1)} LUFS`).toBeLessThan(REFERENCE_LOUDNESS - 4);
    }
  });

  test('le brun, le noir, le vert et toutes les ambiances ne sont pas touchés ; le rose à peine', () => {
    for (const c of ['brown', 'black', 'green'] as const) {
      expect(renderWithCeiling({ layers: [color(c)], master: { gain: 1 } }, 6).minGain, c).toBe(1);
    }
    const pink = renderWithCeiling({ layers: [color('pink')], master: { gain: 1 } }, 6).minGain;
    expect(20 * Math.log10(pink)).toBeGreaterThan(-1.5);
    for (const a of AMBIANCES) {
      expect(renderWithCeiling({ layers: a.layers, master: { gain: 1 } }, 12).minGain, a.id).toBe(1);
    }
  });

  test('empiler des couches ne dépasse ni le plafond de sonie, ni celui des aigus', () => {
    const many = (c: NoiseColor) => Array.from({ length: 6 }, (_, i) => ({ ...color(c), id: `${c}${i}` }));
    const brown = renderWithCeiling({ layers: many('brown'), master: { gain: 1 } }, 8).l.subarray(SR * 3);
    expect(kWeightedLoudness(brown)).toBeLessThan(LOUDNESS_CEILING + 0.5);
    const white = renderWithCeiling({ layers: many('white'), master: { gain: 1 } }, 8).l.subarray(SR * 3);
    expect(trebleLevel(white)).toBeLessThan(TREBLE_CEILING + 0.5);
    expect(kWeightedLoudness(white)).toBeLessThan(LOUDNESS_CEILING + 0.5);
  });

  test("pas de bouffée au démarrage : le blanc ne dépasse jamais le niveau où il s'installe", () => {
    const e = new Engine(SR, 22);
    e.setScene({ layers: [color('white')], master: { gain: 1 } });
    e.play(400);
    const [l] = renderEngine(e, SR * 4, 128);
    const settled = kWeightedLoudness(l.subarray(SR * 2));
    const meanSquareDb = (x: Float32Array) => 10 * Math.log10(x.reduce((a, v) => a + v * v, 0) / x.length + 1e-20);
    const settledRms = meanSquareDb(l.subarray(SR * 2));
    // Fenêtres de 100 ms sur les deux premières secondes
    const win = SR / 10;
    for (let start = 0; start + win <= SR * 2; start += win) {
      const rmsDb = meanSquareDb(l.subarray(start, start + win));
      expect(rmsDb - settledRms, `à ${(start / SR).toFixed(1)} s`).toBeLessThan(1);
    }
    expect(settled).toBeLessThan(REFERENCE_LOUDNESS - 4);
  });
});
