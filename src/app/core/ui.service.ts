import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ListenTab } from './store.service';

/** État d'interface partagé entre les écrans (feuilles ouvertes, horloge pour les décomptes). */
@Injectable({ providedIn: 'root' })
export class UiService {
  /** Son dont la feuille de réglages est ouverte. */
  readonly soundSheet = signal<string | null>(null);
  readonly timerSheet = signal(false);
  /** Écran de nuit (plein écran) ouvert. */
  readonly night = signal(false);
  /** Onglet choisi dans Écouter pendant cette session (null : celui par défaut). */
  readonly listenTab = signal<ListenTab | null>(null);
  /** Horloge à la minute près, pour les décomptes affichés. */
  readonly now = signal(Date.now());

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 10_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
    document.addEventListener('visibilitychange', () => this.now.set(Date.now()));
  }
}
