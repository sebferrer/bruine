import { effect, inject, Injectable, untracked } from '@angular/core';
import { AudioEngineService } from './audio-engine.service';
import { PlayerService } from './player.service';

/**
 * Le niveau réel de ce qui sort du moteur, pour faire vivre les cercles qui jouent : chacun reçoit
 * --pulse, entre -1 et 1, l'écart du niveau instantané à sa moyenne lente. Un bruit stable frémit à
 * peine ; une houle fait respirer le cercle. Ne tourne que pendant la lecture, écran allumé, 30 fois
 * par seconde, et seulement pour les cercles inscrits (pas de recalcul de styles de toute la page).
 */
@Injectable({ providedIn: 'root' })
export class LevelService {
  private readonly audio = inject(AudioEngineService);
  private readonly player = inject(PlayerService);
  private readonly targets = new Set<HTMLElement>();
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private raf = 0;
  private frame = 0;
  private fast = Number.NaN;
  private slow = Number.NaN;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    effect(() => {
      const on = this.player.playing() && this.audio.running();
      untracked(() => (on ? this.start() : this.stop()));
    });
  }

  /** Un cercle qui joue s'inscrit ; il se désinscrit quand il s'arrête ou disparaît. */
  watch(el: HTMLElement): void {
    this.targets.add(el);
  }

  unwatch(el: HTMLElement): void {
    this.targets.delete(el);
    el.style.removeProperty('--pulse');
  }

  private start(): void {
    if (this.raf) return;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.frame++ % 2 === 0 && !document.hidden) this.tick();
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.fast = this.slow = Number.NaN;
    for (const el of this.targets) el.style.setProperty('--pulse', '0');
  }

  private tick(): void {
    const analyser = this.audio.analyser;
    if (!analyser || this.targets.size === 0 || this.reduced.matches) return;
    if (!this.buffer || this.buffer.length !== analyser.fftSize) this.buffer = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (let i = 0; i < this.buffer.length; i++) sum += this.buffer[i] * this.buffer[i];
    const db = 10 * Math.log10(sum / this.buffer.length + 1e-12);
    if (Number.isNaN(this.fast)) this.fast = this.slow = db;
    this.fast += (db - this.fast) * 0.35;
    this.slow += (db - this.slow) * 0.02;
    // ±3 dB autour de la moyenne lente : tout le débattement
    const pulse = Math.max(-1, Math.min(1, (this.fast - this.slow) / 3)).toFixed(3);
    for (const el of this.targets) el.style.setProperty('--pulse', pulse);
  }
}
