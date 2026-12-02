import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Lang, StoreService } from '../core/store.service';
import { I18nService, LANGS } from '../i18n/i18n.service';

/** Les pages annexes du site, dans l'ordre du pied de page. Les adresses sont aussi dans start.routes.web.ts. */
const LINKS = [
  { path: '/updates', label: 'site.updates' },
  { path: '/privacy', label: 'site.privacy' },
  { path: '/terms-conditions', label: 'site.terms' },
] as const;

/** Pied de page du site : le choix de la langue, les pages annexes, et qui fait Bruine. */
@Component({
  selector: 'b-site-foot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <footer class="foot">
      <ul class="langs" [attr.aria-label]="i18n.t('settings.language')">
        @for (l of languages; track l.id) {
          <li>
            <button type="button" [attr.lang]="l.id" [attr.aria-pressed]="lang() === l.id" (click)="pickLang(l.id)">{{ l.name }}</button>
          </li>
        }
      </ul>
      <ul class="links">
        @for (link of links; track link.path) {
          <li>
            <a [routerLink]="link.path" routerLinkActive="here" ariaCurrentWhenActive="page">{{ i18n.t(link.label) }}</a>
          </li>
        }
      </ul>
      <p class="small">{{ i18n.t('home.madeBy') }}</p>
    </footer>
  `,
  styles: `
    :host {
      display: block;
    }
    .foot {
      max-width: 1040px;
      margin: 0 auto;
      padding: 12px var(--gutter) 0;
      border-top: 1px solid var(--line);
      color: var(--ink-2);
      font-size: 15px;
      text-align: center;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      padding: 0;
      list-style: none;
    }
    .langs {
      gap: 4px;
      margin: 16px 0 8px;
    }
    .langs button {
      min-height: 40px;
      padding: 0 12px;
      border-radius: 10px;
      color: var(--ink-3);
      font-size: 14px;
    }
    .langs button[aria-pressed='true'] {
      background: var(--panel);
      color: var(--ink);
      font-weight: 600;
    }
    .links {
      gap: 0 22px;
      margin: 0;
    }
    .links a {
      display: inline-flex;
      align-items: center;
      min-height: 40px;
      text-decoration: underline;
      text-decoration-thickness: 1px;
      text-underline-offset: 3px;
      text-decoration-color: var(--ink-4);
    }
    .links a.here {
      color: var(--ink);
      font-weight: 600;
    }
    .small {
      margin: 8px 0 16px;
      color: var(--ink-3);
      font-size: 13px;
    }
  `,
})
export class SiteFoot {
  protected readonly i18n = inject(I18nService);
  private readonly store = inject(StoreService);

  protected readonly links = LINKS;
  protected readonly languages = LANGS;
  protected readonly lang = this.store.lang;

  protected pickLang(id: Lang): void {
    this.store.lang.set(id);
  }
}
