import { computed, Injectable, signal } from '@angular/core';
import { LayerSpec, MasterSpec, Scene } from '../../dsp/types';
import { AudioEngineService } from './audio-engine.service';
import { Playback, PlaybackState } from './native-playback';

export interface Playable {
  /** Identifiant d'un son, 'atelier', ou 'demo:<leçon>'. */
  id: string;
  title: string;
  kind: 'sound' | 'atelier' | 'demo';
  layers: LayerSpec[];
  master?: MasterSpec;
}

/**
 * Ce qui joue, et comment : lecture, pause, minuterie, notification de lecture.
 * Les écrans ne parlent qu'à ce service ; lui parle au moteur et au plugin natif.
 */
@Injectable({ providedIn: 'root' })
export class PlayerService {
  readonly current = signal<Playable | null>(null);
  readonly playing = signal(false);
  /** Fin de la minuterie (ms depuis epoch) pendant la lecture. */
  readonly timerEnd = signal<number | null>(null);
  /** Durée restante gardée de côté pendant une pause. */
  private timerHeld: number | null = null;
  private nativeStarted = false;

  private readonly timerHeldSignal = signal<number | null>(null);
  readonly timerActive = computed(() => this.timerEnd() !== null || this.timerHeldSignal() !== null);

  constructor(private readonly audio: AudioEngineService) {
    audio.onEvent((e) => {
      if (e.type === 'paused') {
        void audio.suspend();
      } else if (e.type === 'ended') {
        this.playing.set(false);
        this.timerEnd.set(null);
        this.setHeld(null);
        void audio.suspend();
        void this.native('stop');
      }
    });
    void Playback.addListener('action', ({ action }) => {
      if (action === 'play') void this.resume();
      else if (action === 'pause') this.pause();
      else this.stop();
    });
  }

  isCurrent(id: string): boolean {
    return this.current()?.id === id;
  }

  isPlaying(id: string): boolean {
    return this.playing() && this.isCurrent(id);
  }

  /** Joue un son (fondu enchaîné si autre chose jouait déjà). */
  async play(item: Playable): Promise<void> {
    this.current.set(item);
    this.audio.setScene(sceneOf(item));
    await this.start();
  }

  /** Met à jour ce qui joue sans couper (réglages modifiés en direct). */
  refresh(item: Playable): void {
    if (!this.isCurrent(item.id)) return;
    this.current.set(item);
    this.audio.setScene(sceneOf(item));
    if (this.playing()) void this.native('update');
  }

  async resume(): Promise<void> {
    if (!this.current()) return;
    await this.start();
  }

  private async start(): Promise<void> {
    await this.audio.play(450);
    this.playing.set(true);
    if (this.timerHeld !== null) this.armTimer(this.timerHeld);
    await this.native(this.nativeStarted ? 'update' : 'start');
  }

  pause(): void {
    if (!this.playing()) return;
    this.audio.pause(450);
    this.playing.set(false);
    const end = this.timerEnd();
    if (end !== null) {
      this.setHeld(Math.max(0, end - Date.now()));
      this.timerEnd.set(null);
      this.audio.setSleep(null);
    }
    void this.native('update');
  }

  toggle(): void {
    if (this.playing()) this.pause();
    else void this.resume();
  }

  stop(): void {
    this.pause();
    this.cancelTimer();
    void this.native('stop');
  }

  /** Minuterie de sommeil, en minutes. Le fondu de sortie dure un cinquième du temps (10 min au plus). */
  setTimer(minutes: number | null): void {
    if (minutes === null) {
      this.cancelTimer();
    } else if (this.playing()) {
      this.armTimer(minutes * 60_000);
    } else {
      this.setHeld(minutes * 60_000);
    }
    if (this.nativeStarted) void this.native('update');
  }

  private armTimer(ms: number): void {
    const seconds = ms / 1000;
    const fade = Math.min(600, Math.max(20, seconds * 0.2));
    this.audio.setSleep(seconds, fade);
    this.timerEnd.set(Date.now() + ms);
    this.setHeld(null);
  }

  private cancelTimer(): void {
    this.audio.setSleep(null);
    this.timerEnd.set(null);
    this.setHeld(null);
  }

  private setHeld(ms: number | null): void {
    this.timerHeld = ms;
    this.timerHeldSignal.set(ms);
  }

  /** Temps restant (ms), que la lecture soit en cours ou en pause. */
  timerRemaining(now: number): number | null {
    const end = this.timerEnd();
    if (end !== null) return Math.max(0, end - now);
    return this.timerHeldSignal();
  }

  private async native(op: 'start' | 'update' | 'stop'): Promise<void> {
    try {
      if (op === 'stop') {
        this.nativeStarted = false;
        await Playback.stop();
        return;
      }
      const item = this.current();
      if (!item) return;
      const state: PlaybackState = {
        title: item.title,
        subtitle: item.kind === 'demo' ? 'Leçon' : 'Bruine',
        playing: this.playing(),
        endsAt: this.timerEnd(),
      };
      if (op === 'start') {
        await Playback.start(state);
        this.nativeStarted = true;
      } else {
        await Playback.update(state);
      }
    } catch (err) {
      console.warn('Lecture en arrière-plan indisponible', err);
    }
  }
}

export function sceneOf(item: Playable): Scene {
  return { layers: item.layers, master: item.master ?? { gain: 1 } };
}
