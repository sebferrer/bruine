import { effect, inject, Injectable } from '@angular/core';
import { PlayerService } from './player.service';
import { COLORS, layerColors } from './sounds';

/**
 * L'appli prend la couleur du son choisi : le fond se teinte légèrement de sa teinte (la moyenne de ses
 * couches, pondérée par leur volume). Le fondu est fait en CSS (--tint, --tint-on dans styles.css).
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
