import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { NOISE_COLORS, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { PlayerService } from '../core/player.service';
import { AMBIANCES, COLOR_SOUNDS, DiscPart, layerColors, Sound } from '../core/sounds';
import { Lang, StoreService } from '../core/store.service';
import { I18nService, LANGS } from '../i18n/i18n.service';
import { LISTEN_URL } from '../platform';
import { GetApp } from '../ui/get-app';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';

/** Les couleurs de la page d'accueil : les six classiques. Les autres sont dans l'appli. */
const MAIN_COLORS: NoiseColor[] = ['white', 'pink', 'brown', 'grey', 'blue', 'violet'];

interface ColorCard {
  sound: Sound;
  color: NoiseColor;
  parts: DiscPart[];
}

/**
 * Page d'accueil du site web (pas dans l'appli Android) : ce qu'est un bruit coloré et à quoi il sert,
 * les couleurs à écouter tout de suite, puis l'appli. Les cercles jouent avec le même moteur que l'appli.
 */
@Component({
  selector: 'b-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NoiseDisc, Icon, GetApp],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
})
export class HomePage {
  protected readonly i18n = inject(I18nService);
  protected readonly player = inject(PlayerService);
  private readonly library = inject(LibraryService);
  private readonly store = inject(StoreService);

  protected readonly listenUrl = LISTEN_URL;
  protected readonly cards: ColorCard[] = MAIN_COLORS.map((color) => {
    const sound = COLOR_SOUNDS.find((s) => s.color === color)!;
    return { sound, color, parts: layerColors(sound.layers) };
  });
  /** Le grand cercle du haut : un bruit rose, le plus courant. */
  protected readonly hero = this.cards.find((c) => c.color === 'pink')!;
  /** Plus petit sur un téléphone, pour que les couleurs arrivent vite sous le titre. */
  protected readonly heroSize = matchMedia('(min-width: 820px)').matches ? 232 : 172;
  protected readonly moreColors = NOISE_COLORS.length - MAIN_COLORS.length;
  protected readonly ambianceCount = AMBIANCES.length;
  protected readonly uses = ['sleep', 'focus', 'rest', 'learn'] as const;
  protected readonly features = ['ambiances', 'atelier', 'night', 'loop', 'privacy'] as const;
  protected readonly languages = LANGS;
  protected readonly lang = this.store.lang;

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

  protected pickLang(id: Lang): void {
    this.store.lang.set(id);
  }
}
