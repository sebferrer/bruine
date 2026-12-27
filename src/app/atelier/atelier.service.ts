import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { LayerSpec, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { Playable, PlayerService } from '../core/player.service';
import { defaultVariant, Sound } from '../core/sounds';
import { Draft, emptyDraft, SavedMix, StoreService } from '../core/store.service';
import { I18nService } from '../i18n/i18n.service';

/** Number of changes that can be undone. */
const HISTORY_SIZE = 100;
/**
 * Changes to the same setting in quick succession (a slider being dragged, a name being typed) count as one:
 * undo goes straight back to the value before the gesture.
 */
const MERGE_WITHIN_MS = 1000;

/** The mix being made in the Studio (kept even when leaving the screen). */
@Injectable({ providedIn: 'root' })
export class AtelierService {
  private readonly store = inject(StoreService);
  private readonly player = inject(PlayerService);
  private readonly library = inject(LibraryService);
  private readonly i18n = inject(I18nService);

  readonly draft = this.store.draft;
  readonly layers = computed(() => this.draft().layers);
  readonly saved = computed(() => {
    const d = this.draft();
    if (!d.mixId) return false;
    const mix = this.store.mixes().find((m) => m.id === d.mixId);
    return !!mix && mix.name === d.name && JSON.stringify(mix.layers) === JSON.stringify(d.layers);
  });

  constructor() {
    // Studio settings are heard live
    effect(() => {
      const item = this.playable();
      untracked(() => this.player.refresh(item));
    });
  }

  readonly playable = computed<Playable>(() => ({
    id: 'atelier',
    title: this.draft().name.trim() || this.i18n.t('player.untitled'),
    kind: 'atelier',
    layers: this.layers().map((l) => ({ ...l, id: `atelier/${l.id}` })),
    master: { gain: 1 },
  }));

  /** The previous states (most recent last) and the undone ones, for undo and redo. */
  private readonly past = signal<Draft[]>([]);
  private readonly future = signal<Draft[]>([]);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);
  private lastChange: { key: string; at: number } | null = null;

  /**
   * Call right before each change to the mix. `key` groups changes made to the same setting in quick
   * succession (without a key, every change counts).
   */
  private record(key?: string): void {
    const now = Date.now();
    const merge = key !== undefined && this.lastChange?.key === key && now - this.lastChange.at < MERGE_WITHIN_MS;
    this.lastChange = key === undefined ? null : { key, at: now };
    if (merge) return;
    this.past.update((p) => [...p, structuredClone(this.draft())].slice(-HISTORY_SIZE));
    this.future.set([]);
  }

  undo(): void {
    const previous = this.past().at(-1);
    if (!previous) return;
    this.past.update((p) => p.slice(0, -1));
    this.future.update((f) => [...f, structuredClone(this.draft())]);
    this.restore(previous);
  }

  redo(): void {
    const next = this.future().at(-1);
    if (!next) return;
    this.future.update((f) => f.slice(0, -1));
    this.past.update((p) => [...p, structuredClone(this.draft())].slice(-HISTORY_SIZE));
    this.restore(next);
  }

  private restore(draft: Draft): void {
    this.lastChange = null;
    this.removed.set(null);
    this.draft.set(draft);
    if (!draft.layers.length && this.player.isCurrent('atelier')) this.player.pause();
    else this.takeOver();
  }

  /** Last layer removed, so that it can be restored for a few seconds. */
  readonly removed = signal<{ layer: LayerSpec; index: number } | null>(null);
  private removedTimer: ReturnType<typeof setTimeout> | null = null;

  play(): void {
    void this.player.play(this.playable());
  }

  /**
   * In the Studio, what is being adjusted must be heard: if another sound is playing (one from the Listen
   * screen), the Studio mix takes its place on the first change.
   */
  private takeOver(): void {
    if (!this.player.isCurrent('atelier') && this.player.playing() && this.layers().length) this.play();
  }

  private nextId(): string {
    const ids = new Set(this.layers().map((l) => l.id));
    let i = 1;
    while (ids.has(`c${i}`)) i++;
    return `c${i}`;
  }

  private defaultName(): string {
    return this.i18n.t('atelier.defaultName', { n: this.store.mixes().length + 1 });
  }

  addLayer(color: NoiseColor): void {
    const layer: LayerSpec = {
      id: this.nextId(),
      source: { kind: 'noise', color, variant: defaultVariant(color) },
      gain: this.layers().length ? 0.6 : 0.9,
    };
    this.record();
    // A new mix gets a provisional name, which can be changed
    const name = this.draft().name.trim() ? this.draft().name : this.defaultName();
    this.draft.update((d) => ({ ...d, name, layers: [...d.layers, layer] }));
    // Adding a layer means wanting to hear it
    if (!this.player.isPlaying('atelier')) this.play();
  }

  updateLayer(id: string, patch: Partial<LayerSpec>): void {
    this.record(`${id}:${Object.keys(patch).sort().join(',')}`);
    this.draft.update((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
    this.takeOver();
  }

  removeLayer(id: string): void {
    const index = this.layers().findIndex((l) => l.id === id);
    if (index < 0) return;
    this.record();
    this.removed.set({ layer: this.layers()[index], index });
    if (this.removedTimer) clearTimeout(this.removedTimer);
    this.removedTimer = setTimeout(() => this.removed.set(null), 6000);
    this.draft.update((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== id) }));
    if (!this.layers().length && this.player.isCurrent('atelier')) this.player.pause();
  }

  undoRemove(): void {
    const r = this.removed();
    if (!r) return;
    this.record();
    this.draft.update((d) => {
      const layers = [...d.layers];
      layers.splice(Math.min(r.index, layers.length), 0, r.layer);
      return { ...d, layers };
    });
    this.removed.set(null);
    this.takeOver();
  }

  setName(name: string): void {
    this.record('name');
    this.draft.update((d) => ({ ...d, name }));
  }

  reset(): void {
    this.record();
    if (this.player.isCurrent('atelier')) this.player.pause();
    this.draft.set(emptyDraft());
  }

  /**
   * Loads a sound from the Listen screen. The user's own mix is edited; anything else is copied (as `name`,
   * if given).
   */
  loadFrom(sound: Sound, mixId: string | null, label: string, name?: string): void {
    this.record();
    this.draft.set({
      mixId,
      name: name ?? (mixId ? label : this.defaultName()),
      layers: sound.layers.map((l, i) => ({ ...structuredClone(l), id: `c${i + 1}` })),
    });
    this.takeOver();
  }

  /**
   * Saves the mix, puts it in "My mixes" and empties the Studio for the next one. If the mix was playing, it
   * keeps playing under its name, like any sound of the Listen screen.
   */
  save(): SavedMix {
    const d = this.draft();
    const name = d.name.trim() || this.defaultName();
    const wasPlaying = this.player.isPlaying('atelier');
    const mix = this.store.saveMix(name, d.layers, d.mixId);
    this.draft.set(emptyDraft());
    // A new mix begins: the history starts from scratch
    this.past.set([]);
    this.future.set([]);
    this.lastChange = null;
    const sound = this.library.find(`mix-${mix.id}`);
    if (sound) {
      this.store.lastSoundId.set(sound.id);
      if (wasPlaying) void this.player.play(this.library.playable(sound));
      else if (this.player.isCurrent('atelier')) this.player.current.set(this.library.playable(sound));
    }
    return mix;
  }
}
