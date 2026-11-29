import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/** État d'interface partagé entre les écrans (feuilles ouvertes, horloge pour les décomptes). */
@Injectable({ providedIn: 'root' })
export class UiService {
  /** Son dont la feuille de réglages est ouverte. */
  readonly soundSheet = signal<string | null>(null);
  readonly timerSheet = signal(false);
  /** Horloge à la minute près, pour les décomptes affichés. */
  readonly now = signal(Date.now());

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 10_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
    document.addEventListener('visibilitychange', () => this.now.set(Date.now()));
  }
}

/** « 1 h 05 », « 42 min », « 50 s ». */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds} s`;
  const minutes = Math.ceil(totalSeconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

export function formatClock(epoch: number): string {
  const d = new Date(epoch);
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatHz(f: number): string {
  if (f >= 10000) return `${(f / 1000).toFixed(1).replace('.', ',').replace(',0', '')} kHz`;
  if (f >= 1000) return `${(f / 1000).toFixed(2).replace('.', ',').replace(/,?0+$/, '')} kHz`;
  return `${Math.round(f)} Hz`;
}

export function formatPercent(v: number): string {
  return `${Math.round(v * 100)} %`;
}

export function formatDb(v: number): string {
  if (Math.abs(v) < 0.05) return '0 dB par octave';
  const s = v.toFixed(1).replace('.', ',').replace(',0', '');
  return `${v > 0 ? '+' : ''}${s} dB par octave`;
}
