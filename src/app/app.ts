import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LibraryService } from './core/library.service';
import { StoreService } from './core/store.service';
import { SoundSheet } from './listen/sound-sheet';
import { PlayerBar } from './player/player-bar';
import { Icon } from './ui/icon';

@Component({
  selector: 'b-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PlayerBar, SoundSheet, Icon],
  template: `
    <main>
      <router-outlet />
    </main>
    <div class="dock">
      <b-player-bar />
      <nav aria-label="Sections">
        <a routerLink="/" routerLinkActive="here" [routerLinkActiveOptions]="{ exact: true }">
          <b-icon name="listen" [size]="22" />
          Écouter
        </a>
        <a routerLink="/atelier" routerLinkActive="here">
          <b-icon name="atelier" [size]="22" />
          Atelier
        </a>
        <a routerLink="/comprendre" routerLinkActive="here">
          <b-icon name="learn" [size]="22" />
          Comprendre
        </a>
      </nav>
    </div>
    <b-sound-sheet />
  `,
  styles: `
    :host {
      display: block;
      min-height: 100dvh;
    }
    main {
      padding-top: env(safe-area-inset-top);
      padding-bottom: calc(var(--bar) + var(--tabs) + env(safe-area-inset-bottom) + 24px);
      max-width: 640px;
      margin: 0 auto;
    }
    .dock {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 10;
      background: var(--bg);
      border-top: 1px solid var(--line);
      padding-bottom: env(safe-area-inset-bottom);
    }
    nav {
      display: flex;
      max-width: 640px;
      margin: 0 auto;
      height: var(--tabs);
    }
    nav a {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      color: var(--ink-3);
      text-decoration: none;
      font-size: 12px;
    }
    nav a.here {
      color: var(--ink);
      font-weight: 600;
    }
  `,
})
export class App {
  constructor() {
    const store = inject(StoreService);
    // Retrouve le dernier son écouté dès le démarrage
    inject(LibraryService);
    effect(() => {
      const theme = store.theme();
      document.documentElement.dataset['theme'] = theme;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', theme === 'dark' ? '#121212' : '#ffffff');
    });
  }
}
