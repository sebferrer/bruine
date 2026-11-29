import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LibraryService } from './core/library.service';
import { StoreService } from './core/store.service';
import { TintService } from './core/tint.service';
import { I18nService } from './i18n/i18n.service';
import { SoundSheet } from './listen/sound-sheet';
import { PlayerBar } from './player/player-bar';
import { Icon } from './ui/icon';
import { Slide } from './ui/slide';

/**
 * Tout ce qui reste à l'écran est en haut : menu et barre de lecture. Rien n'est fixé en bas,
 * pour ne jamais passer sous la barre de navigation d'Android, quel que soit le téléphone (boutons
 * retour/accueil des anciens modèles compris).
 *
 * Trois niveaux qui ne se ressemblent pas, pour qu'on ne les confonde pas : le sélecteur de page
 * (pastille sur fond gris), ce qui joue (cercle, titre, lecture), puis les onglets de la page (soulignés).
 */
@Component({
  selector: 'b-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PlayerBar, SoundSheet, Icon, Slide],
  template: `
    <header class="top">
      <div class="nav-row">
        <nav class="switch" bSlide [attr.aria-label]="i18n.t('nav.main')">
          <a routerLink="/" routerLinkActive="here" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="listenActive">
            <b-icon name="listen" [size]="18" />
            {{ i18n.t('nav.listen') }}
          </a>
          <a routerLink="/atelier" routerLinkActive="here" ariaCurrentWhenActive="page">
            <b-icon name="atelier" [size]="18" />
            {{ i18n.t('nav.atelier') }}
          </a>
        </nav>
        <a routerLink="/reglages" routerLinkActive="here" class="gear" [attr.aria-label]="i18n.t('nav.settings')">
          <b-icon name="settings" [size]="22" />
        </a>
      </div>
      <b-player-bar />
    </header>
    <main>
      <router-outlet />
    </main>
    <b-sound-sheet />
  `,
  styles: `
    :host {
      display: block;
      min-height: 100dvh;
    }
    .top {
      position: sticky;
      top: 0;
      z-index: 10;
      padding-top: env(safe-area-inset-top);
      background: var(--bg);
      border-bottom: 1px solid var(--line);
    }
    .nav-row {
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: 640px;
      margin: 0 auto;
      padding: 8px 8px 0 16px;
    }
    /* Le sélecteur de page : deux cases égales, la pastille glisse de l'une à l'autre (bSlide) */
    .switch {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 1fr;
      padding: 3px;
      border-radius: 13px;
      background: var(--panel);
      --slide-radius: 10px;
    }
    .switch a {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      height: 38px;
      color: var(--ink-3);
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      transition: color 0.2s;
    }
    .switch a.here {
      color: var(--ink);
    }
    .gear {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 13px;
      color: var(--ink-2);
      transition: background 0.2s, color 0.2s;
    }
    .gear.here {
      color: var(--ink);
      background: var(--panel);
    }
    main {
      max-width: 640px;
      margin: 0 auto;
      /* De la marge en bas : même sur un téléphone qui déclarerait mal sa barre de navigation, rien n'est caché */
      padding-bottom: calc(max(env(safe-area-inset-bottom), 48px) + 24px);
    }
  `,
})
export class App {
  protected readonly i18n = inject(I18nService);
  /** « Écouter » reste allumé même avec un onglet dans l'adresse (/?tab=mine). */
  protected readonly listenActive: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };

  constructor() {
    const store = inject(StoreService);
    // Retrouve le dernier son écouté dès le démarrage
    inject(LibraryService);
    // Le fond prend la couleur du son choisi
    inject(TintService);
    effect(() => {
      const theme = store.theme();
      document.documentElement.dataset['theme'] = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', theme === 'dark' ? '#0f131b' : '#fbfaf7');
    });
  }
}
