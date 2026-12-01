import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { LayerSpec, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { Playable, PlayerService } from '../core/player.service';
import { defaultVariant, Sound } from '../core/sounds';
import { Draft, emptyDraft, SavedMix, StoreService } from '../core/store.service';
import { I18nService } from '../i18n/i18n.service';

/** Nombre de modifications qu'on peut annuler. */
const HISTORY_SIZE = 100;
/**
 * Les modifications d'un même réglage qui se suivent de près (un curseur qu'on fait glisser, un nom
 * qu'on tape) ne comptent que pour une : annuler ramène d'un coup à la valeur d'avant le geste.
 */
const MERGE_WITHIN_MS = 1000;

/** Le mélange en cours de fabrication dans l'atelier (gardé même si on quitte l'écran). */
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
    // Les réglages de l'atelier s'entendent en direct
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

  /** Les états d'avant (le plus récent en dernier) et ceux qu'on a annulés, pour annuler et rétablir. */
  private readonly past = signal<Draft[]>([]);
  private readonly future = signal<Draft[]>([]);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);
  private lastChange: { key: string; at: number } | null = null;

  /**
   * À appeler juste avant chaque modification du mélange. `key` regroupe les modifications d'un même
   * réglage faites coup sur coup (sans clé, chaque modification compte).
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

  /** Dernière couche retirée, pour pouvoir l'annuler quelques secondes. */
  readonly removed = signal<{ layer: LayerSpec; index: number } | null>(null);
  private removedTimer: ReturnType<typeof setTimeout> | null = null;

  play(): void {
    void this.player.play(this.playable());
  }

  /**
   * Dans l'atelier, ce qu'on règle doit s'entendre : si un autre son joue (un son de l'écran Écouter), le
   * mélange de l'atelier prend sa place dès la première modification.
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
    // Un mélange qui commence prend un nom provisoire, qu'on peut changer
    const name = this.draft().name.trim() ? this.draft().name : this.defaultName();
    this.draft.update((d) => ({ ...d, name, layers: [...d.layers, layer] }));
    // Ajouter une couche, c'est vouloir l'entendre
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

  /** Reprend un son de l'écran Écouter. Un mélange à soi se modifie ; le reste se copie (sous `name`, s'il est donné). */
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
   * Enregistre le mélange, le range dans « Mes mélanges » et vide l'atelier pour le suivant. Si le mélange
   * jouait, il continue de jouer, sous son nom, comme n'importe quel son de l'écran Écouter.
   */
  save(): SavedMix {
    const d = this.draft();
    const name = d.name.trim() || this.defaultName();
    const wasPlaying = this.player.isPlaying('atelier');
    const mix = this.store.saveMix(name, d.layers, d.mixId);
    this.draft.set(emptyDraft());
    // Un nouveau mélange commence : l'historique repart de zéro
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
