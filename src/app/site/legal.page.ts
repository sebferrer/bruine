import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { typo } from '../core/typo';
import { I18nService } from '../i18n/i18n.service';
import { LegalDoc } from './legal';
import { contentLang, Localized } from './localized';
import { PRIVACY } from './privacy';
import { SitePage } from './site-page';
import { TERMS } from './terms';

/** Les pages légales, par la clé `doc` de leur route (start.routes.web.ts). */
const DOCS: Record<string, Localized<LegalDoc>> = { privacy: PRIVACY, terms: TERMS };

function frenchTypo(doc: LegalDoc): LegalDoc {
  return {
    title: typo(doc.title),
    description: doc.description,
    blocks: doc.blocks.map((b) => ({
      heading: b.heading && typo(b.heading),
      text: b.text?.map(typo),
      list: b.list?.map(typo),
      links: b.links,
    })),
  };
}

/**
 * Pages /privacy et /terms-conditions du site, au même format que celles de Life Notes : un titre,
 * puis des paragraphes sous des intertitres. Le texte existe en anglais et en français.
 */
@Component({
  selector: 'b-legal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SitePage],
  template: `
    <b-site-page [heading]="doc().title" [description]="doc().description" [contentLang]="lang()">
      <div class="prose">
        @for (block of doc().blocks; track $index) {
          @if (block.heading; as heading) {
            <h2>{{ heading }}</h2>
          }
          @for (paragraph of block.text; track $index) {
            <p>{{ paragraph }}</p>
          }
          @if (block.list; as items) {
            <ul>
              @for (item of items; track $index) {
                <li>{{ item }}</li>
              }
            </ul>
          }
          @if (block.links; as links) {
            <ul>
              @for (link of links; track link.href) {
                <li>
                  <a class="link" [href]="link.href" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
                </li>
              }
            </ul>
          }
        }
      </div>
    </b-site-page>
  `,
  styles: `
    .prose {
      margin-top: 28px;
    }
    h2 {
      margin: 28px 0 0;
      font-size: 17px;
    }
    p,
    ul {
      margin: 12px 0 0;
    }
    ul {
      padding-left: 22px;
    }
    li::marker {
      color: var(--ink-4);
    }
    a {
      overflow-wrap: anywhere;
    }
  `,
})
export class LegalPage {
  private readonly i18n = inject(I18nService);
  private readonly source = DOCS[inject(ActivatedRoute).snapshot.data['doc']] ?? PRIVACY;

  /** Le texte existe en anglais et en français : les autres langues lisent l'anglais. */
  protected readonly lang = computed(() => contentLang(this.i18n.lang()));
  protected readonly doc = computed(() => {
    const lang = this.lang();
    return lang === 'fr' ? frenchTypo(this.source.fr) : this.source.en;
  });
}
