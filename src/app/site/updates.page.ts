import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { typo } from '../core/typo';
import { I18nService } from '../i18n/i18n.service';
import { contentLang } from './localized';
import { Release, RELEASES } from './releases';
import { SitePage } from './site-page';

/**
 * Page /updates du site : le journal des versions, au même format que celui de Life Notes
 * (une section par version, son numéro et sa date à gauche, la liste des changements à droite).
 */
@Component({
  selector: 'b-updates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SitePage],
  template: `
    <b-site-page
      [heading]="i18n.t('site.updates')"
      [sub]="i18n.t('site.updatesSub')"
      [description]="i18n.t('site.updatesDescription')"
    >
      <div class="releases" [attr.lang]="lang()">
        @for (release of releases; track release.version) {
          <section class="release" [id]="'v' + release.version">
            <div>
              <h2>v{{ release.version }}</h2>
              <time [attr.datetime]="release.date">{{ release.date }}</time>
            </div>
            <ul>
              @for (note of notes(release); track $index) {
                <li>{{ note }}</li>
              }
            </ul>
          </section>
        }
      </div>
    </b-site-page>
  `,
  styles: `
    .releases {
      margin-top: 36px;
    }
    .release {
      display: grid;
      grid-template-columns: 170px minmax(0, 1fr);
      gap: 8px 32px;
      padding: 28px 0;
      border-top: 1px solid var(--line);
    }
    h2 {
      margin: 0;
      font-size: 20px;
      font-variant-numeric: tabular-nums;
    }
    time {
      display: block;
      margin-top: 4px;
      color: var(--ink-3);
      font-size: 15px;
      font-variant-numeric: tabular-nums;
    }
    ul {
      margin: 0;
      padding-left: 20px;
    }
    li {
      margin-bottom: 8px;
    }
    li:last-child {
      margin-bottom: 0;
    }
    li::marker {
      color: var(--ink-4);
    }
    @media (max-width: 640px) {
      .release {
        grid-template-columns: 1fr;
      }
      time {
        margin-bottom: 8px;
      }
    }
  `,
})
export class UpdatesPage {
  protected readonly i18n = inject(I18nService);
  protected readonly releases = RELEASES;
  /** Les notes existent en anglais et en français : les autres langues lisent l'anglais. */
  protected readonly lang = computed(() => contentLang(this.i18n.lang()));

  protected notes(release: Release): string[] {
    return this.lang() === 'fr' ? release.notes.fr.map(typo) : release.notes.en;
  }
}
