import { Injectable } from '@angular/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Scene } from '../../dsp/types';
import { isNative } from '../core/native-playback';
import type { ExportMessage, ExportRequest } from './export.worker';

export const EXPORT_RATE = 48000;

export function exportSize(seconds: number): number {
  return 44 + seconds * EXPORT_RATE * 4;
}

/** Nom de fichier lisible et sans caractères problématiques. */
export function fileName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `bruine-${base || 'mix'}.wav`;
}

@Injectable({ providedIn: 'root' })
export class ExportService {
  /**
   * Rend la scène en WAV puis la propose : téléchargement dans le navigateur, feuille de partage
   * sur Android (Drive, Fichiers, messagerie). Le fichier ne quitte le téléphone que si on le partage.
   */
  async export(
    scene: Scene,
    seconds: number,
    name: string,
    onProgress: (p: number) => void,
    dialogTitle: string,
  ): Promise<void> {
    const native = isNative();
    const file = fileName(name);
    const worker = new Worker(new URL('./export.worker', import.meta.url), { type: 'module' });
    const parts: ArrayBuffer[] = [];
    let writes = Promise.resolve();

    try {
      await new Promise<void>((resolve, reject) => {
        worker.onmessage = ({ data }: MessageEvent<ExportMessage>) => {
          if (data.type === 'chunk') {
            onProgress(data.progress);
            if (native) {
              const chunk = data.data as string;
              const first = data.index === 0;
              writes = writes.then(async () => {
                if (first) {
                  await Filesystem.writeFile({ path: file, data: chunk, directory: Directory.Cache });
                } else {
                  await Filesystem.appendFile({ path: file, data: chunk, directory: Directory.Cache });
                }
              });
            } else {
              parts.push(data.data as ArrayBuffer);
            }
          } else if (data.type === 'done') {
            resolve();
          } else {
            reject(new Error(data.message));
          }
        };
        worker.onerror = (e) => reject(new Error(e.message));
        const request: ExportRequest = { scene, seconds, sampleRate: EXPORT_RATE, base64: native };
        worker.postMessage(request);
      });
    } finally {
      worker.terminate();
    }

    if (native) {
      await writes;
      const { uri } = await Filesystem.getUri({ path: file, directory: Directory.Cache });
      await Share.share({ title: file, url: uri, dialogTitle });
    } else {
      const blob = new Blob(parts, { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  }
}
