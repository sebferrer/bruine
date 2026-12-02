import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../i18n/i18n.service';
import { GetApp } from '../ui/get-app';

/** Barre du haut des pages du site : le nom, qui ramène à l'accueil, et l'appli à portée de main. */
@Component({
  selector: 'b-site-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, GetApp],
  template: `
    <header class="bar">
      <a class="brand" routerLink="/" [attr.aria-label]="i18n.t('home.title')">
        <img src="logo.svg" alt="" width="34" height="34" />
        <span>Bruine</span>
      </a>
      <b-get-app [compact]="true" />
    </header>
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      max-width: 1040px;
      margin: 0 auto;
      padding: calc(env(safe-area-inset-top) + 12px) var(--gutter) 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: var(--display);
      font-variation-settings: 'SOFT' 100;
      font-size: 23px;
      font-weight: 600;
      text-decoration: none;
    }
    .brand img {
      border-radius: 9px;
    }
  `,
})
export class SiteBar {
  protected readonly i18n = inject(I18nService);
}
