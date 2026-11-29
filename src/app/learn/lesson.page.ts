import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked, ViewEncapsulation } from '@angular/core';
import { StoreService } from '../core/store.service';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NoiseColor } from '../../dsp/types';
import { Icon } from '../ui/icon';
import { AncDemo, MicDemo, StegoDemo } from './demos/special-demos';
import { OnePoleDemo, NoiseDemo, SpectrogramDemo } from './demos/noise-demos';
import { FourierDemo, SamplingDemo, ToneDemo } from './demos/tone-demos';
import { VossDemo, WalkDemo } from './demos/algo-demos';
import { LESSONS, lessonTitle } from './lessons';
import { parseLesson } from './markdown';

@Component({
  selector: 'b-lesson',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Icon,
    ToneDemo,
    SamplingDemo,
    FourierDemo,
    NoiseDemo,
    SpectrogramDemo,
    OnePoleDemo,
    VossDemo,
    WalkDemo,
    AncDemo,
    StegoDemo,
    MicDemo,
  ],
  templateUrl: './lesson.page.html',
  styleUrl: './lesson.page.css',
  // Le texte des leçons arrive en HTML (Markdown rendu) : ses styles ne peuvent pas être encapsulés
  encapsulation: ViewEncapsulation.None,
})
export class LessonPage {
  readonly slug = input.required<string>();
  private readonly titleService = inject(Title);

  protected readonly index = computed(() => LESSONS.findIndex((l) => l.slug === this.slug()));
  protected readonly lesson = computed(() => LESSONS[this.index()]);
  protected readonly parsed = computed(() => (this.lesson() ? parseLesson(this.lesson().source) : null));
  protected readonly next = computed(() => LESSONS[this.index() + 1]);
  protected readonly prev = computed(() => (this.index() > 0 ? LESSONS[this.index() - 1] : undefined));
  protected readonly number = computed(() => this.index() + 1);
  protected readonly title = lessonTitle;

  private readonly store = inject(StoreService);

  constructor() {
    effect(() => {
      const slug = this.lesson()?.slug;
      if (slug && !untracked(() => this.store.read()).includes(slug)) {
        untracked(() => this.store.read.update((r) => [...r, slug]));
      }
    });
    effect(() => {
      const p = this.parsed();
      if (p) this.titleService.setTitle(p.title.replace(/[\u00A0\u202F]/g, ' '));
    });
  }

  protected colors(value: string | undefined): NoiseColor[] {
    return (value ?? 'white,pink').split(',') as NoiseColor[];
  }
}
