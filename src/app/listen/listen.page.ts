import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { PlayerService } from '../core/player.service';
import { AMBIANCES, COLOR_SOUNDS, layerColors, Sound } from '../core/sounds';
import { UiService } from '../core/ui.service';
import { NoiseDisc } from '../ui/noise-disc';
import { Icon } from '../ui/icon';

/** Taille des cercles : les bruits graves prennent plus de place que les aigus. */
const COLOR_SIZE: Record<NoiseColor, number> = {
  brown: 116,
  pink: 110,
  grey: 106,
  white: 104,
  blue: 100,
  violet: 96,
};

const LONG_PRESS_MS = 550;

@Component({
  selector: 'b-listen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, RouterLink, NgTemplateOutlet, Icon],
  templateUrl: './listen.page.html',
  styleUrl: './listen.page.css',
})
export class ListenPage {
  protected readonly library = inject(LibraryService);
  protected readonly player = inject(PlayerService);
  private readonly ui = inject(UiService);

  protected readonly colorSounds = COLOR_SOUNDS;
  protected readonly ambiances = AMBIANCES;

  private pressTimer: ReturnType<typeof setTimeout> | null = null;
  private longPressed = false;

  protected colorsOf(sound: Sound) {
    return layerColors(sound.layers);
  }

  /** Même règle pour les mélanges : la taille suit le poids de leurs couleurs, un peu réduite. */
  protected sizeOf(sound: Sound): number {
    const parts = layerColors(sound.layers);
    const total = parts.reduce((s, p) => s + p.weight, 0);
    if (!total) return 110;
    const size = parts.reduce((s, p) => s + COLOR_SIZE[p.color] * p.weight, 0) / total;
    if (sound.kind === 'color') return Math.round(size);
    return Math.round((sound.kind === 'ambiance' ? 0.96 : 0.9) * size);
  }

  protected tap(sound: Sound): void {
    if (this.longPressed) {
      this.longPressed = false;
      return;
    }
    this.library.tap(sound);
  }

  protected pressStart(sound: Sound): void {
    this.pressEnd();
    this.longPressed = false;
    this.pressTimer = setTimeout(() => {
      this.longPressed = true;
      this.ui.soundSheet.set(sound.id);
    }, LONG_PRESS_MS);
  }

  protected pressEnd(): void {
    if (this.pressTimer) clearTimeout(this.pressTimer);
    this.pressTimer = null;
  }
}
