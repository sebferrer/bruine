import { inject, Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { filter } from 'rxjs';
import { LISTEN_URL } from '../platform';
import { isNative } from './native-playback';
import { PlayerService } from './player.service';

const pathOf = (url: string) => url.split(/[?#]/)[0] || '/';

/**
 * Android back button. In order:
 * 1. it closes what is open over the page (night screen, sheets), the most recent first;
 * 2. it goes back to the previous page (Settings → Studio → Listen), never further than Listen;
 * 3. on Listen, it quits the app. If a sound is playing, the app only goes to the background: the sound
 *    continues, with its notification, as Android does for music players.
 */
@Injectable({ providedIn: 'root' })
export class BackService {
  private readonly router = inject(Router);
  private readonly player = inject(PlayerService);
  /** What is open over the page: how to close it, most recent last. */
  private readonly overlays: (() => void)[] = [];
  /** The pages visited since Listen, Listen included. */
  private pages: string[] = [LISTEN_URL];

  constructor() {
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => this.visit(e.urlAfterRedirects));
    if (isNative()) void App.addListener('backButton', () => this.back());
    // Access for the Playwright tests only (navigator.webdriver is only true under automation)
    if (navigator.webdriver) (window as unknown as { bruineBack: () => void }).bruineBack = () => this.back();
  }

  /** A screen opens over the page: back will close it first. Returns a function that removes it. */
  open(close: () => void): () => void {
    this.overlays.push(close);
    return () => {
      const i = this.overlays.lastIndexOf(close);
      if (i >= 0) this.overlays.splice(i, 1);
    };
  }

  back(): void {
    const close = this.overlays.at(-1);
    if (close) {
      close();
      return;
    }
    if (this.pages.length > 1) {
      this.pages.pop();
      void this.router.navigateByUrl(this.pages.at(-1)!);
      return;
    }
    if (!isNative()) return;
    if (this.player.playing()) void App.minimizeApp();
    else void App.exitApp();
  }

  /** Going back to Listen starts from scratch; going back to a page already visited forgets the ones after it. */
  private visit(url: string): void {
    const path = pathOf(url);
    if (path === LISTEN_URL) {
      this.pages = [url];
      return;
    }
    const seen = this.pages.findIndex((p) => pathOf(p) === path);
    if (seen >= 0) this.pages = [...this.pages.slice(0, seen), url];
    else this.pages.push(url);
  }
}
