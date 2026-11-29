/// <reference lib="webworker" />
import { Engine } from '../../dsp/engine';
import { Rng } from '../../dsp/rng';
import { Scene } from '../../dsp/types';

/**
 * Export WAV : le même moteur que la lecture, rendu hors temps réel dans un Worker.
 * On écrit du PCM 16 bits stéréo par morceaux d'une seconde, sans jamais tout garder en mémoire.
 */
export interface ExportRequest {
  scene: Scene;
  seconds: number;
  sampleRate: number;
  /** Morceaux en base64 (pour le plugin Filesystem sur Android) plutôt qu'en binaire. */
  base64: boolean;
}

export type ExportMessage =
  | { type: 'chunk'; index: number; data: ArrayBuffer | string; progress: number }
  | { type: 'done' }
  | { type: 'error'; message: string };

function wavHeader(frames: number, sampleRate: number): Uint8Array {
  const dataBytes = frames * 4;
  const buf = new ArrayBuffer(44);
  const v = new DataView(buf);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 2, true); // stéréo
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  text(36, 'data');
  v.setUint32(40, dataBytes, true);
  return new Uint8Array(buf);
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

addEventListener('message', ({ data }: MessageEvent<ExportRequest>) => {
  try {
    const { scene, seconds, sampleRate, base64 } = data;
    const frames = Math.round(seconds * sampleRate);
    const engine = new Engine(sampleRate, 20261129);
    engine.setScene(scene);
    engine.play(1);
    const dither = new Rng(7);
    const block = sampleRate;
    const left = new Float32Array(block);
    const right = new Float32Array(block);
    const fadeIn = Math.min(frames / 4, sampleRate);
    const fadeOut = Math.min(frames / 4, sampleRate * 2);
    let done = 0;
    let index = 0;
    while (done < frames) {
      const n = Math.min(block, frames - done);
      engine.render(left, right, n);
      const header = index === 0 ? wavHeader(frames, sampleRate) : null;
      const out = new Uint8Array((header ? 44 : 0) + n * 4);
      if (header) out.set(header);
      const pcm = new DataView(out.buffer, header ? 44 : 0);
      for (let i = 0; i < n; i++) {
        const t = done + i;
        let g = 1;
        if (t < fadeIn) g = t / fadeIn;
        const rest = frames - t;
        if (rest < fadeOut) g = Math.min(g, rest / fadeOut);
        // Dither triangulaire avant de passer en 16 bits
        const l = left[i] * g * 32767 + (dither.unit() - dither.unit());
        const r = right[i] * g * 32767 + (dither.unit() - dither.unit());
        pcm.setInt16(i * 4, Math.max(-32768, Math.min(32767, Math.round(l))), true);
        pcm.setInt16(i * 4 + 2, Math.max(-32768, Math.min(32767, Math.round(r))), true);
      }
      done += n;
      const progress = done / frames;
      if (base64) {
        postMessage({ type: 'chunk', index, data: toBase64(out), progress } satisfies ExportMessage);
      } else {
        postMessage({ type: 'chunk', index, data: out.buffer, progress } satisfies ExportMessage, [out.buffer]);
      }
      index++;
    }
    postMessage({ type: 'done' } satisfies ExportMessage);
  } catch (err) {
    postMessage({ type: 'error', message: String(err) } satisfies ExportMessage);
  }
});
