import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { LayerSpec, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { Playable, PlayerService } from '../core/player.service';
import { defaultVariant, Sound } from '../core/sounds';
import { emptyDraft, SavedMix, StoreService } from '../core/store.service';
import { I18nService } from '../i18n/i18n.service';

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
    // Un mélange qui commence prend un nom provisoire, qu'on peut changer
    const name = this.draft().name.trim() ? this.draft().name : this.defaultName();
    this.draft.update((d) => ({ ...d, name, layers: [...d.layers, layer] }));
    // Ajouter une couche, c'est vouloir l'entendre
    if (!this.player.isPlaying('atelier')) this.play();
  }

  updateLayer(id: string, patch: Partial<LayerSpec>): void {
    this.draft.update((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
    this.takeOver();
  }

  removeLayer(id: string): void {
    const index = this.layers().findIndex((l) => l.id === id);
    if (index < 0) return;
    this.removed.set({ layer: this.layers()[index], index });
    if (this.removedTimer) clearTimeout(this.removedTimer);
    this.removedTimer = setTimeout(() => this.removed.set(null), 6000);
    this.draft.update((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== id) }));
    if (!this.layers().length && this.player.isCurrent('atelier')) this.player.pause();
  }

  undoRemove(): void {
    const r = this.removed();
    if (!r) return;
    this.draft.update((d) => {
      const layers = [...d.layers];
      layers.splice(Math.min(r.index, layers.length), 0, r.layer);
      return { ...d, layers };
    });
    this.removed.set(null);
    this.takeOver();
  }

  setName(name: string): void {
    this.draft.update((d) => ({ ...d, name }));
  }

  reset(): void {
    if (this.player.isCurrent('atelier')) this.player.pause();
    this.draft.set(emptyDraft());
  }

  /** Reprend un son de l'écran Écouter. Un mélange à soi se modifie ; le reste se copie. */
  loadFrom(sound: Sound, mixId: string | null, label: string): void {
    this.draft.set({
      mixId,
      name: mixId ? label : this.defaultName(),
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
    const sound = this.library.find(`mix-${mix.id}`);
    if (sound) {
      this.store.lastSoundId.set(sound.id);
      if (wasPlaying) void this.player.play(this.library.playable(sound));
      else if (this.player.isCurrent('atelier')) this.player.current.set(this.library.playable(sound));
    }
    return mix;
  }
}
