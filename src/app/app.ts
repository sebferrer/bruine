import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { BackService } from './core/back.service';
import { LibraryService } from './core/library.service';
import { SharedService } from './core/shared.service';
import { StoreService } from './core/store.service';
import { TintService } from './core/tint.service';
import { UiService } from './core/ui.service';
import { I18nService } from './i18n/i18n.service';
import { LISTEN_URL, SITE_PAGES, WEB_SITE } from './platform';
import { SoundSheet } from './listen/sound-sheet';
import { PlayerBar } from './player/player-bar';
import { Icon } from './ui/icon';
import { Slide } from './ui/slide';

/** « /updates », « /updates/ » et « /updates#v0.1.0 » désignent la même page du site. */
function isSitePage(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return SITE_PAGES.includes(path.length > 1 ? path.replace(/\/$/, '') : path);
}

/**
 * Tout ce qui reste à l'écran est en haut : menu et barre de lecture. Rien n'est fixé en bas,
 * pour ne jamais passer sous la barre de navigation d'Android, quel que soit le téléphone (boutons
 * retour/accueil des anciens modèles compris).
 *
 * Trois niveaux qui ne se ressemblent pas, pour qu'on ne les confonde pas : le sélecteur de page
 * (pastille sur fond gris), ce qui joue (cercle, titre, lecture), puis les onglets de la page (soulignés).
 *
 * Sur le site web, l'accueil et ses pages annexes (mises à jour, pages légales) ont leur propre mise
 * en page : ni menu ni barre de lecture.
 */
@Component({
  selector: 'b-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PlayerBar, SoundSheet, Icon, Slide],
  template: `
    @if (!onSite()) {
      <header class="top">
        <div class="nav-row">
          @if (web) {
            <a routerLink="/" class="home" [attr.aria-label]="i18n.t('nav.home')">
              <img src="logo.svg" alt="" width="34" height="34" />
            </a>
          }
          <nav class="switch" [class.three]="!!shared.mix()" bSlide [attr.aria-label]="i18n.t('nav.main')">
            <a [routerLink]="listenUrl" routerLinkActive="here" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="listenActive">
              <b-icon name="listen" [size]="18" />
              {{ i18n.t('nav.listen') }}
            </a>
            <a routerLink="/studio" routerLinkActive="here" ariaCurrentWhenActive="page">
              <b-icon name="atelier" [size]="18" />
              {{ i18n.t('nav.atelier') }}
            </a>
            @if (shared.mix()) {
              <a routerLink="/shared" routerLinkActive="here" ariaCurrentWhenActive="page">
                <b-icon name="share" [size]="18" />
                {{ i18n.t('nav.shared') }}
              </a>
            }
          </nav>
          <a routerLink="/settings" routerLinkActive="here" class="gear" [attr.aria-label]="i18n.t('nav.settings')">
            <b-icon name="settings" [size]="22" />
          </a>
        </div>
        <b-player-bar />
      </header>
    }
    <main [class.wide]="onSite()">
      <router-outlet />
    </main>
    <b-sound-sheet />
    <div class="toast-zone" role="status">
      @if (ui.toast(); as text) {
        <div class="toast">{{ text }}</div>
      }
    </div>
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
    .home {
      display: grid;
      place-items: center;
      flex: none;
      width: 40px;
      height: 44px;
    }
    .home img {
      border-radius: 9px;
    }
    .switch {
      flex: 1;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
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
    /* Trois onglets sur un petit écran : les mots suffisent */
    .switch.three b-icon {
      display: none;
    }
    .toast {
      position: fixed;
      left: 16px;
      right: 16px;
      bottom: calc(max(env(safe-area-inset-bottom), 48px) + 16px);
      z-index: 30;
      max-width: 420px;
      margin: 0 auto;
      padding: 14px 18px;
      border-radius: 14px;
      background: var(--primary);
      color: var(--on-primary);
      font-size: 15px;
      font-weight: 600;
      text-align: center;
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
    /* Les pages du site prennent toute la largeur et gèrent leurs marges */
    main.wide {
      max-width: none;
      padding-bottom: 0;
    }
  `,
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly ui = inject(UiService);
  protected readonly shared = inject(SharedService);
  protected readonly web = WEB_SITE;
  protected readonly listenUrl = LISTEN_URL;
  /** Sur une page du site, accueil ou page annexe (jamais dans l'appli Android). */
  protected readonly onSite = WEB_SITE
    ? toSignal(
        inject(Router).events.pipe(
          filter((e): e is NavigationEnd => e instanceof NavigationEnd),
          map((e) => isSitePage(e.urlAfterRedirects)),
        ),
        { initialValue: isSitePage(location.pathname) },
      )
    : () => false;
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
    // Bouton retour d'Android : ferme ce qui est ouvert, revient en arrière, puis quitte depuis Écouter
    inject(BackService);
    effect(() => {
      const theme = store.theme();
      document.documentElement.dataset['theme'] = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', theme === 'dark' ? '#0f131b' : '#fbfaf7');
    });
  }
}
