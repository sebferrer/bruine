import { computed, inject, Injectable } from '@angular/core';
import { MasterSpec } from '../../dsp/types';
import { Playable, PlayerService } from './player.service';
import { AMBIANCES, COLOR_SOUNDS, Sound } from './sounds';
import { SoundTweak, StoreService } from './store.service';
import { AudioEngineService } from './audio-engine.service';

/** Les sons de l'écran Écouter : couleurs, ambiances, et les mélanges enregistrés depuis l'atelier. */
@Injectable({ providedIn: 'root' })
export class LibraryService {
  private readonly store = inject(StoreService);
  private readonly player = inject(PlayerService);
  private readonly audio = inject(AudioEngineService);

  readonly mine = computed<Sound[]>(() =>
    this.store.mixes().map((m) => ({
      id: `mix-${m.id}`,
      name: m.name.trim() || 'mélange sans nom',
      hint: m.layers.length > 1 ? `${m.layers.length} couches` : '1 couche',
      kind: 'mine',
      layers: m.layers,
    })),
  );

  readonly all = computed(() => [...COLOR_SOUNDS, ...AMBIANCES, ...this.mine()]);

  constructor() {
    // Au démarrage, on retrouve le dernier son écouté (sans le lancer)
    const last = this.store.lastSoundId();
    const sound = last ? this.find(last) : undefined;
    if (sound && !this.player.current()) {
      const item = this.playable(sound);
      this.player.current.set(item);
      this.audio.setScene({ layers: item.layers, master: item.master! });
    }
  }

  find(id: string): Sound | undefined {
    return this.all().find((s) => s.id === id);
  }

  mixIdOf(sound: Sound): string | null {
    return sound.kind === 'mine' ? sound.id.slice(4) : null;
  }

  playable(sound: Sound): Playable {
    return {
      id: sound.id,
      title: sound.name,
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
