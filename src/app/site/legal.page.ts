import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { typo } from '../core/typo';
import { I18nService } from '../i18n/i18n.service';
import { LegalDoc } from './legal';
import { contentLang, Localized } from './localized';
import { PRIVACY } from './privacy';
import { SitePage } from './site-page';
import { TERMS } from './terms';

/** The legal pages, by the `doc` key of their route (start.routes.web.ts). */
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
 * The /privacy and /terms-conditions pages of the site, in the same format as the Life Notes ones: a title,
 * then paragraphs under subheadings. The text exists in English and French.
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

  /** The text exists in English and French: the other languages read the English one. */
  protected readonly lang = computed(() => contentLang(this.i18n.lang()));
  protected readonly doc = computed(() => {
    const lang = this.lang();
    return lang === 'fr' ? frenchTypo(this.source.fr) : this.source.en;
  });
}
