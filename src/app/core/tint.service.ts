import { effect, inject, Injectable } from '@angular/core';
import { PlayerService } from './player.service';
import { COLORS, layerColors } from './sounds';

/**
 * The app takes the color of the chosen sound: the background is lightly tinted with it (the average of its
 * layers, weighted by their volume). The fade is done in CSS (--tint, --tint-on in styles.css).
 */
@Injectable({ providedIn: 'root' })
export class TintService {
  private readonly player = inject(PlayerService);

  constructor() {
    effect(() => {
      const style = document.documentElement.style;
      const parts = layerColors(this.player.current()?.layers ?? []);
      const total = parts.reduce((s, p) => s + p.weight, 0);
      if (!total) {
        style.setProperty('--tint-on', '0');
        return;
      }
      const rgb = [0, 0, 0];
      for (const p of parts) {
        const v = parseInt(COLORS[p.color].hue.slice(1), 16);
        const w = p.weight / total;
        rgb[0] += ((v >> 16) & 255) * w;
        rgb[1] += ((v >> 8) & 255) * w;
        rgb[2] += (v & 255) * w;
      }
      style.setProperty('--tint', `rgb(${rgb.map((c) => Math.round(c)).join(' ')})`);
      style.setProperty('--tint-on', '1');
    });
  }
}
