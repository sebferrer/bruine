import { effect, Injectable, signal } from '@angular/core';
import { FilterSpec, LayerSpec } from '../../dsp/types';

export interface SavedMix {
  id: string;
  name: string;
  layers: LayerSpec[];
  createdAt: number;
  updatedAt: number;
}

/** Réglages rapides d'un son de l'écran Écouter (appliqués par-dessus le son, sans le modifier). */
export interface SoundTweak {
  volume: number;
  lowpass: FilterSpec;
  highpass: FilterSpec;
}

export interface Draft {
  /** Mélange enregistré qu'on est en train de modifier, s'il y en a un. */
  mixId: string | null;
  name: string;
  layers: LayerSpec[];
}

interface Persisted {
  version: 1;
  mixes: SavedMix[];
  tweaks: Record<string, SoundTweak>;
  draft: Draft;
  lastSoundId: string | null;
  lastTimer: number | null;
  theme: Theme;
  read: string[];
}

export type Theme = 'dark' | 'light';

const KEY = 'bruine.v1';

export const DEFAULT_TWEAK: SoundTweak = {
  volume: 1,
  lowpass: { on: false, freq: 4000 },
  highpass: { on: false, freq: 120 },
};

export function emptyDraft(): Draft {
  return { mixId: null, name: '', layers: [] };
}

/**
 * Tout ce que l'appli retient, dans le stockage local du téléphone. Rien ne sort de l'appareil.
 */
@Injectable({ providedIn: 'root' })
export class StoreService {
  readonly mixes = signal<SavedMix[]>([]);
  readonly tweaks = signal<Record<string, SoundTweak>>({});
  readonly draft = signal<Draft>(emptyDraft());
  readonly lastSoundId = signal<string | null>(null);
  readonly lastTimer = signal<number | null>(30);
  readonly theme = signal<Theme>('light');
  /** Leçons déjà ouvertes (pour la coche du sommaire). */
  readonly read = signal<string[]>([]);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: Persisted | null = null;

  constructor() {
    this.load();
    // L'appli passe en arrière-plan (ou Android la ferme) : on écrit tout de suite ce qui attendait
    const flush = () => {
      if (this.pending) this.save(this.pending);
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
    effect(() => {
      const data: Persisted = {
        version: 1,
        mixes: this.mixes(),
        tweaks: this.tweaks(),
        draft: this.draft(),
        lastSoundId: this.lastSoundId(),
        lastTimer: this.lastTimer(),
        theme: this.theme(),
        read: this.read(),
      };
      this.pending = data;
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.save(data), 300);
    });
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<Persisted>;
      if (Array.isArray(data.mixes)) this.mixes.set(data.mixes);
      if (data.tweaks && typeof data.tweaks === 'object') this.tweaks.set(data.tweaks);
      if (data.draft && Array.isArray(data.draft.layers)) this.draft.set(data.draft);
      if (typeof data.lastSoundId === 'string') this.lastSoundId.set(data.lastSoundId);
      if (data.lastTimer === null || typeof data.lastTimer === 'number') this.lastTimer.set(data.lastTimer);
      if (data.theme === 'dark' || data.theme === 'light') this.theme.set(data.theme);
      if (Array.isArray(data.read)) this.read.set(data.read.filter((x) => typeof x === 'string'));
    } catch {
      // Stockage illisible : on repart de zéro plutôt que de planter
    }
  }

  private save(data: Persisted): void {
    this.pending = null;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // Stockage plein ou interdit (navigation privée) : tant pis pour cette fois
    }
  }

  tweakFor(soundId: string): SoundTweak {
    return this.tweaks()[soundId] ?? DEFAULT_TWEAK;
  }

  setTweak(soundId: string, tweak: SoundTweak): void {
    this.tweaks.update((all) => ({ ...all, [soundId]: tweak }));
  }

  resetTweak(soundId: string): void {
    this.tweaks.update((all) => {
      const { [soundId]: _removed, ...rest } = all;
      return rest;
    });
  }

  saveMix(name: string, layers: LayerSpec[], id: string | null): SavedMix {
    const now = Date.now();
    const existing = id ? this.mixes().find((m) => m.id === id) : undefined;
    const mix: SavedMix = existing
      ? { ...existing, name, layers: structuredClone(layers), updatedAt: now }
      : { id: `m${now.toString(36)}`, name, layers: structuredClone(layers), createdAt: now, updatedAt: now };
    this.mixes.update((all) => (existing ? all.map((m) => (m.id === mix.id ? mix : m)) : [...all, mix]));
    return mix;
  }

  deleteMix(id: string): void {
    this.mixes.update((all) => all.filter((m) => m.id !== id));
    if (this.draft().mixId === id) this.draft.update((d) => ({ ...d, mixId: null }));
  }
}
