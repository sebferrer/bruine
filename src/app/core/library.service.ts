import { computed, effect, inject, Injectable, untracked } from '@angular/core';
import { MasterSpec } from '../../dsp/types';
import { I18nService } from '../i18n/i18n.service';
import { AudioEngineService } from './audio-engine.service';
import { Playable, PlayerService } from './player.service';
import { AMBIANCES, COLOR_SOUNDS, Sound } from './sounds';
import { SoundTweak, StoreService } from './store.service';

/** Les sons de l'écran Écouter : couleurs, ambiances, et les mélanges enregistrés depuis l'atelier. */
@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly store = inject(StoreService);
  private readonly player = inject(PlayerService);
  private readonly audio = inject(AudioEngineService);
  private readonly i18n = inject(I18nService);

  readonly mine = computed<Sound[]>(() =>
    [...this.store.mixes()]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((m) => ({ id: `mix-${m.id}`, kind: 'mine', name: m.name, layers: m.layers })),
  );

  readonly all = computed(() => [...COLOR_SOUNDS, ...AMBIANCES, ...this.mine()]);

  /** Les favoris, dans l'ordre où on les a ajoutés (un mélange supprimé disparaît de lui-même). */
  readonly favorites = computed(() =>
    this.store
      .favorites()
      .map((id) => this.all().find((s) => s.id === id))
      .filter((s): s is Sound => !!s),
  );

  constructor() {
    // Au démarrage, on retrouve le dernier son écouté (sans le lancer)
    const last = this.store.lastSoundId();
    const sound = last ? this.find(last) : undefined;
    if (sound && !this.player.current()) {
      const item = this.playable(sound);
      this.player.current.set(item);
      this.audio.setScene(this.player.sceneOf(item));
    }
    // Changer de langue renomme aussi ce qui joue (barre de lecture, notification)
    effect(() => {
      this.i18n.lang();
      untracked(() => {
        const current = this.player.current();
        const s = current?.kind === 'sound' ? this.find(current.id) : undefined;
        if (s) this.player.current.set({ ...current!, title: this.label(s) });
      });
    });
  }

  find(id: string): Sound | undefined {
    return this.all().find((s) => s.id === id);
  }

  mixIdOf(sound: Sound): string | null {
    return sound.kind === 'mine' ? sound.id.slice(4) : null;
  }

  label(sound: Sound): string {
    if (sound.kind === 'color') return this.i18n.t(`colors.${sound.color}.name`);
    if (sound.kind === 'ambiance') return this.i18n.t(`ambiances.${sound.id}.name`);
    return sound.name?.trim() || this.i18n.t('player.untitled');
  }

  hint(sound: Sound): string {
    if (sound.kind === 'color') return this.i18n.t(`colors.${sound.color}.image`);
    if (sound.kind === 'ambiance') return this.i18n.t(`ambiances.${sound.id}.hint`);
    const n = sound.layers.length;
    return n === 1 ? this.i18n.t('listen.layer') : this.i18n.t('listen.layers', { count: n });
  }

  playable(sound: Sound): Playable {
    return {
      id: sound.id,
      title: this.label(sound),
      kind: 'sound',
      // Identifiants préfixés : passer d'un son à l'autre fait toujours un fondu enchaîné
      layers: sound.layers.map((l) => ({ ...l, id: `${sound.id}/${l.id}` })),
      master: masterOf(this.store.tweakFor(sound.id)),
    };
  }

  /** Toucher un cercle : lance le son, ou le met en pause s'il jouait déjà. */
  tap(sound: Sound): void {
    if (this.player.isCurrent(sound.id)) {
      this.player.toggle();
      return;
    }
    this.store.lastSoundId.set(sound.id);
    void this.player.play(this.playable(sound));
  }

  setTweak(sound: Sound, tweak: SoundTweak): void {
    this.store.setTweak(sound.id, tweak);
    this.player.refresh(this.playable(sound));
  }

  resetTweak(sound: Sound): void {
    this.store.resetTweak(sound.id);
    this.player.refresh(this.playable(sound));
  }
}

export function masterOf(tweak: SoundTweak): MasterSpec {
  return { gain: tweak.volume, lowpass: tweak.lowpass, highpass: tweak.highpass };
}
