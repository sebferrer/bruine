import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NOISE_COLORS, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { PlayerService } from '../core/player.service';
import { AMBIANCES, COLOR_SOUNDS, DiscPart, layerColors, Sound } from '../core/sounds';
import { I18nService } from '../i18n/i18n.service';
import { LISTEN_URL } from '../platform';
import { SiteBar } from '../site/site-bar';
import { SiteFoot } from '../site/site-foot';
import { GetApp } from '../ui/get-app';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';

/** The colors of the home page: the six classics. The others are in the app. */
const MAIN_COLORS: NoiseColor[] = ['white', 'pink', 'brown', 'grey', 'blue', 'violet'];

interface ColorCard {
  sound: Sound;
  color: NoiseColor;
  parts: DiscPart[];
}

/**
 * Home page of the website (not in the Android app): what a colored noise is and what it is for, the colors
 * to listen to right away, then the app. The circles play with the same engine as the app.
 */
@Component({
  selector: 'b-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NoiseDisc, Icon, GetApp, SiteBar, SiteFoot],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
})
export class HomePage {
  protected readonly i18n = inject(I18nService);
  protected readonly player = inject(PlayerService);
  private readonly library = inject(LibraryService);

  protected readonly listenUrl = LISTEN_URL;
  protected readonly cards: ColorCard[] = MAIN_COLORS.map((color) => {
    const sound = COLOR_SOUNDS.find((s) => s.color === color)!;
    return { sound, color, parts: layerColors(sound.layers) };
  });
  /** The big circle at the top: a pink noise, the most common one. */
  protected readonly hero = this.cards.find((c) => c.color === 'pink')!;
  /** Smaller on a phone, so that the colors come soon after the title. */
  protected readonly heroSize = matchMedia('(min-width: 820px)').matches ? 232 : 172;
  protected readonly moreColors = NOISE_COLORS.length - MAIN_COLORS.length;
  protected readonly ambianceCount = AMBIANCES.length;
  protected readonly uses = ['sleep', 'focus', 'rest', 'learn'] as const;
  protected readonly features = ['ambiances', 'atelier', 'night', 'loop', 'privacy'] as const;

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    effect(() => {
      title.setTitle(this.i18n.t('home.title'));
      meta.updateTag({ name: 'description', content: this.i18n.t('home.description') });
    });
  }

  protected label(card: ColorCard): string {
    return `${this.i18n.t(`home.colors.${card.color}.title`)}, ${this.i18n.t(`colors.${card.color}.image`)}`;
  }

  protected tap(card: ColorCard): void {
    this.library.tap(card.sound);
  }
}
