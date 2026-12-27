import { effect, Injectable, signal } from '@angular/core';
import { FilterSpec, LayerSpec } from '../../dsp/types';

export interface SavedMix {
  id: string;
  name: string;
  layers: LayerSpec[];
  createdAt: number;
  updatedAt: number;
}

/** Quick settings of a sound on the Listen screen (applied on top of the sound, without changing it). */
export interface SoundTweak {
  volume: number;
  lowpass: FilterSpec;
  highpass: FilterSpec;
}

export interface Draft {
  /** Saved mix being edited, if there is one. */
  mixId: string | null;
  name: string;
  layers: LayerSpec[];
}

export type Theme = 'dark' | 'light';
export type Lang = 'en' | 'fr' | 'de' | 'es' | 'it' | 'pt' | 'ja';

export const LANG_IDS: readonly Lang[] = ['en', 'fr', 'de', 'es', 'it', 'pt', 'ja'];
export type ListenTab = 'favorites' | 'colors' | 'ambiances' | 'mine';

/** Default order: favorites before colors, as the app opens on the first tab that is not empty. */
export const DEFAULT_TABS: ListenTab[] = ['favorites', 'colors', 'ambiances', 'mine'];

interface Persisted {
  version: 1;
  mixes: SavedMix[];
  tweaks: Record<string, SoundTweak>;
  draft: Draft;
  lastSoundId: string | null;
  lastTimer: number | null;
  theme: Theme;
  lang: Lang;
  favorites: string[];
  tabs: ListenTab[];
  volume: number;
  showVolume: boolean;
}

const KEY = 'bruine.v1';

export const DEFAULT_TWEAK: SoundTweak = {
  volume: 1,
  lowpass: { on: false, freq: 4000 },
  highpass: { on: false, freq: 120 },
};

export function emptyDraft(): Draft {
  return { mixId: null, name: '', layers: [] };
}

/** Everything the app remembers, in the phone's local storage. Nothing leaves the device. */
@Injectable({ providedIn: 'root' })
export class StoreService {
  readonly mixes = signal<SavedMix[]>([]);
  readonly tweaks = signal<Record<string, SoundTweak>>({});
  readonly draft = signal<Draft>(emptyDraft());
  readonly lastSoundId = signal<string | null>(null);
  /** Last timer length chosen, in minutes. */
  readonly lastTimer = signal<number | null>(30);
  readonly theme = signal<Theme>('light');
  /**
   * English by default; the other languages are chosen in the settings (and at the bottom of the site's home
   * page).
   */
  readonly lang = signal<Lang>('en');
  /** Favorite sounds (ids of colors, ambiences or mixes). */
  readonly favorites = signal<string[]>([]);
  /** Order of the Listen tabs. */
  readonly tabs = signal<ListenTab[]>(DEFAULT_TABS);
  /** Main volume of the app, on top of the volume of each sound. Only counts if its slider is shown. */
  readonly volume = signal(1);
  /** Volume slider below the playback bar: hidden by default, the phone's buttons are enough. */
  readonly showVolume = signal(false);

  private timer: ReturnType<typeof setTimeout> | null = null;
  private pending: Persisted | null = null;

  constructor() {
    this.load();
    // The app goes to the background (or Android closes it): write right away what was pending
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
        lang: this.lang(),
        favorites: this.favorites(),
        tabs: this.tabs(),
        volume: this.volume(),
        showVolume: this.showVolume(),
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
      if (data.lang && LANG_IDS.includes(data.lang)) this.lang.set(data.lang);
      if (Array.isArray(data.favorites)) this.favorites.set(data.favorites.filter((x) => typeof x === 'string'));
      if (Array.isArray(data.tabs)) {
        // Keep the saved order, completed with the tabs that did not exist yet
        const known = data.tabs.filter((t): t is ListenTab => DEFAULT_TABS.includes(t as ListenTab));
        this.tabs.set([...new Set([...known, ...DEFAULT_TABS])]);
      }
      if (typeof data.volume === 'number') this.volume.set(Math.min(1, Math.max(0, data.volume)));
      if (typeof data.showVolume === 'boolean') this.showVolume.set(data.showVolume);
    } catch {
      // Unreadable storage: start from scratch rather than crash
    }
  }

  private save(data: Persisted): void {
    this.pending = null;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // Storage full or forbidden (private browsing): too bad for this time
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

  isFavorite(soundId: string): boolean {
    return this.favorites().includes(soundId);
  }

  toggleFavorite(soundId: string): void {
    this.favorites.update((all) => (all.includes(soundId) ? all.filter((id) => id !== soundId) : [...all, soundId]));
  }

  moveTab(tab: ListenTab, delta: -1 | 1): void {
    this.tabs.update((all) => {
      const i = all.indexOf(tab);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= all.length) return all;
      const next = [...all];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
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
    this.favorites.update((all) => all.filter((f) => f !== `mix-${id}`));
    if (this.draft().mixId === id) this.draft.update((d) => ({ ...d, mixId: null }));
  }
}
