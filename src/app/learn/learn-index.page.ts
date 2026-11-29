import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NoiseColor } from '../../dsp/types';
import { StoreService } from '../core/store.service';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { LESSONS, lessonMinutes, lessonTitle } from './lessons';

/** Leçons qui parlent d'une couleur : une pastille de la couleur en face du titre. */
const LESSON_COLORS: Record<string, NoiseColor[]> = {
  'bruit-blanc': ['white'],
  'bruit-rose': ['pink'],
  'voss-mccartney': ['pink'],
  'autres-couleurs': ['brown', 'blue', 'violet'],
};

/** Sommaire du volet « La couleur des bruits ». */
@Component({
  selector: 'b-learn-index',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon, NoiseDisc],
  template: `
    <header class="page-bar"><span class="section">Comprendre</span></header>
    <h1 class="page-title">La couleur des bruits</h1>
    <p class="lead">
      J'ai un acouphène, un sifflement qui ne s'arrête jamais. Pour dormir, il me fallait un bruit qui occupe
      l'oreille sans qu'on y pense, et j'ai voulu comprendre comment on le fabrique.
    </p>
    <p class="sign">Sébastien</p>
    <a class="tertiary" href="https://blog.kimi.ovh/p/color-of-noises/" target="_blank" rel="noopener">
      Lire l'article d'origine <b-icon name="chevron" [size]="16" />
    </a>

    <ol class="toc">
      @for (l of lessons; track l.slug; let i = $index) {
        @if (l.bonus && !lessons[i - 1].bonus) {
          <li class="divider"><h2 class="section-title">En plus</h2></li>
        }
        <li>
          <a [routerLink]="l.slug">
            <span class="n">{{ i + 1 }}</span>
            <span class="t">
              <span class="title">{{ title(l) }}</span>
              <span class="sum">{{ l.summary }} <span class="min">{{ minutes(l) }} min</span></span>
            </span>
            @if (colors[l.slug]; as cs) {
              <span class="discs">
                @for (c of cs; track c) {
                  <b-disc [colors]="[{ color: c, weight: 1 }]" [size]="18" />
                }
              </span>
            }
            @if (isRead(l.slug)) {
              <b-icon name="check" [size]="18" class="read" />
            }
          </a>
        </li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; padding: 0 var(--gutter); }
    .section { font-size: 15px; font-weight: 600; color: var(--ink-3); }
    .lead { margin: 8px 0 0; font-size: 17px; line-height: 1.55; max-width: 36ch; }
    .sign { margin: 6px 0 2px; font-size: 15px; color: var(--ink-2); }
    .tertiary { margin-left: -2px; }
    .toc { list-style: none; margin: 14px 0 26px; padding: 0; }
    .toc li + li:not(.divider) a { border-top: 1px solid var(--line); }
    .divider { padding: 22px 0 6px; }
    .toc a { display: flex; align-items: center; gap: 14px; padding: 14px 0; text-decoration: none; }
    .n { width: 22px; flex: none; align-self: flex-start; font-size: 15px; font-weight: 600; color: var(--ink-3); text-align: right; font-variant-numeric: tabular-nums; }
    .t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .title { font-size: 17px; font-weight: 600; }
    .sum { font-size: 14px; color: var(--ink-3); }
    .min { white-space: nowrap; color: var(--ink-4); margin-left: 4px; }
    .discs { display: flex; gap: 2px; flex: none; }
    .read { color: var(--ink-3); flex: none; }
  `,
})
export class LearnIndexPage {
  private readonly store = inject(StoreService);
  protected readonly lessons = LESSONS;
  protected readonly colors = LESSON_COLORS;
  protected readonly title = lessonTitle;
  protected readonly minutes = lessonMinutes;

  protected isRead(slug: string): boolean {
    return this.store.read().includes(slug);
  }
}
