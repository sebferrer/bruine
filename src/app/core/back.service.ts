import { inject, Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { filter } from 'rxjs';
import { LISTEN_URL } from '../platform';
import { isNative } from './native-playback';
import { PlayerService } from './player.service';

const pathOf = (url: string) => url.split(/[?#]/)[0] || '/';

/**
 * Bouton retour d'Android. Dans l'ordre :
 * 1. il ferme ce qui est ouvert par-dessus la page (écran de nuit, feuilles), le dernier ouvert d'abord ;
 * 2. il revient à la page d'avant (Réglages → Atelier → Écouter), sans jamais remonter plus loin qu'Écouter ;
 * 3. sur Écouter, il quitte l'appli. Si un son joue, l'appli passe seulement en arrière-plan : le son
 *    continue, avec sa notification, comme le fait Android pour les lecteurs de musique.
 */
@Injectable({ providedIn: 'root' })
export class BackService {
  private readonly router = inject(Router);
  private readonly player = inject(PlayerService);
  /** Ce qui est ouvert par-dessus la page : de quoi le fermer, le plus récent en dernier. */
  private readonly overlays: (() => void)[] = [];
  /** Les pages visitées depuis Écouter, Écouter compris. */
  private pages: string[] = [LISTEN_URL];

  constructor() {
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => this.visit(e.urlAfterRedirects));
    if (isNative()) void App.addListener('backButton', () => this.back());
    // Accès pour les tests Playwright seulement (navigator.webdriver n'est vrai que sous automatisation)
    if (navigator.webdriver) (window as unknown as { bruineBack: () => void }).bruineBack = () => this.back();
  }

  /** Un écran s'ouvre par-dessus la page : le retour le fermera en premier. Renvoie de quoi le retirer. */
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

  /** Revenir sur Écouter repart de zéro ; revenir sur une page déjà visitée oublie celles d'après. */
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
