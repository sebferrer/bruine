import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ListenTab } from './store.service';

/** Interface state shared between the screens (open sheets, clock for the countdowns). */
@Injectable({ providedIn: 'root' })
export class UiService {
  /** Sound whose settings sheet is open. */
  readonly soundSheet = signal<string | null>(null);
  readonly timerSheet = signal(false);
  /** Night screen (full screen) open. */
  readonly night = signal(false);
  /** Tab chosen in Listen during this session (null: the default one). */
  readonly listenTab = signal<ListenTab | null>(null);
  /** Short message shown at the bottom of the screen ("Link copied"). */
  readonly toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  /** Clock with minute precision, for the countdowns shown. */
  readonly now = signal(Date.now());

  constructor() {
    const id = setInterval(() => this.now.set(Date.now()), 10_000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
    document.addEventListener('visibilitychange', () => this.now.set(Date.now()));
  }

  notify(text: string): void {
    this.toast.set(text);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }
}
