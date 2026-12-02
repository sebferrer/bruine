import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { SiteBar } from './site-bar';
import { SiteFoot } from './site-foot';

/**
 * Cadre des pages annexes du site (mises à jour, confidentialité, conditions) : la barre du haut,
 * un titre, le contenu en colonne étroite, puis le pied de page. Pose aussi le titre de l'onglet.
 */
@Component({
  selector: 'b-site-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SiteBar, SiteFoot],
  template: `
    <b-site-bar />
    <article class="wrap" [attr.lang]="contentLang()">
      <h1>{{ heading() }}</h1>
      @if (sub(); as text) {
        <p class="sub">{{ text }}</p>
      }
      <ng-content />
    </article>
    <b-site-foot />
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: calc(env(safe-area-inset-bottom) + 24px);
    }
    .wrap {
      max-width: 760px;
      margin: 0 auto;
      padding: 28px var(--gutter) 56px;
    }
    h1 {
      margin: 0;
      font-family: var(--display);
      font-variation-settings: 'SOFT' 100;
      font-size: clamp(32px, 6vw, 44px);
      font-weight: 560;
      line-height: 1.1;
      letter-spacing: -0.02em;
      text-wrap: balance;
    }
    .sub {
      margin: 8px 0 0;
      color: var(--ink-2);
      font-size: 17px;
    }
    @media (min-width: 820px) {
      .wrap {
        padding-top: 48px;
        padding-bottom: 80px;
      }
    }
  `,
})
export class SitePage {
  readonly heading = input.required<string>();
  readonly sub = input<string>();
  /** Pour les moteurs de recherche. */
  readonly description = input.required<string>();
  /** Langue du contenu quand toute la page est dans une autre langue que l'interface (pages légales). */
  readonly contentLang = input<string | null>(null);

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    effect(() => {
      title.setTitle(`Bruine - ${this.heading()}`);
      meta.updateTag({ name: 'description', content: this.description() });
    });
  }
}
