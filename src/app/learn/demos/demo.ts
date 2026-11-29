import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  Signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { LayerSpec, NoiseColor } from '../../../dsp/types';
import { AtelierService } from '../../atelier/atelier.service';
import { PlayerService } from '../../core/player.service';
import { defaultVariant } from '../../core/sounds';
import { Icon } from '../../ui/icon';
import { typo } from '../../core/typo';

/**
 * Le son d'une démo passe par le même moteur que le mixeur : c'est un « son » comme un autre,
 * qui remplace ce qui jouait. Quand on quitte la leçon, il se met en pause.
 */
export function useDemo(id: string, title: string | (() => string), layers: Signal<LayerSpec[]>) {
  const player = inject(PlayerService);
  const atelier = inject(AtelierService);
  const router = inject(Router);
  const fullId = `demo:${id}`;
  const item = () => ({
    id: fullId,
    title: typeof title === 'function' ? title() : title,
    kind: 'demo' as const,
    layers: layers(),
  });

  effect(() => {
    const next = item();
    untracked(() => player.refresh(next));
  });
  inject(DestroyRef).onDestroy(() => {
    if (player.isPlaying(fullId)) player.pause();
  });

  return {
    playing: computed(() => player.isPlaying(fullId)),
    toggle(): void {
      if (player.isPlaying(fullId)) player.pause();
      else void player.play(item());
    },
    /** « Envoyer à l'atelier » : l'exemple devient un mélange qu'on peut garder. */
    send(name: string, sent: LayerSpec[] = layers()): void {
      atelier.loadLayers(name, sent);
      void router.navigateByUrl('/atelier');
    },
  };
}

export function noiseLayer(id: string, color: NoiseColor, extra: Partial<LayerSpec> = {}, variant?: string): LayerSpec {
  return { id, source: { kind: 'noise', color, variant: variant ?? defaultVariant(color) }, gain: 0.9, ...extra };
}

/** Cadre commun des démos : bouton d'écoute, contenu, légende. */
@Component({
  selector: 'b-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <figure>
      <div class="bar">
        <button type="button" class="play" (click)="toggle.emit()" [attr.aria-pressed]="playing()">
          <b-icon [name]="playing() ? 'pause' : 'play'" [size]="16" />
          {{ playing() ? 'Pause' : 'Écouter' }}
        </button>
        @if (sendable()) {
          <button type="button" class="send link" (click)="send.emit()">Envoyer à l'atelier</button>
        }
      </div>
      <div class="body"><ng-content /></div>
      @if (caption()) {
        <figcaption>{{ typo(caption()) }}</figcaption>
      }
    </figure>
  `,
  styles: `
    figure {
      margin: 26px 0;
      padding: 14px 14px 16px;
      border-radius: 16px;
      background: var(--panel);
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 10px;
    }
    .play {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 40px;
      padding: 0 16px 0 12px;
      border-radius: 20px;
      background: var(--primary);
      color: var(--on-primary);
      font-weight: 600;
      font-size: 14px;
    }
    .send {
      font-size: 14px;
      padding: 8px 0;
    }
    .body {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    figcaption {
      margin-top: 12px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--ink-3);
    }
  `,
})
export class DemoFrame {
  protected readonly typo = typo;
  readonly playing = input(false);
  readonly caption = input('');
  readonly sendable = input(false);
  readonly toggle = output<void>();
  readonly send = output<void>();
}
