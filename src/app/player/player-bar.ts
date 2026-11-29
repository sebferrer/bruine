import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { PlayerService } from '../core/player.service';
import { layerColors } from '../core/sounds';
import { formatClock, formatDuration, UiService } from '../core/ui.service';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { TimerSheet } from './timer-sheet';

/** La barre du bas : ce qui joue, la minuterie, lecture/pause. */
@Component({
  selector: 'b-player-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, Icon, TimerSheet],
  template: `
    <div class="bar">
      @if (player.current(); as item) {
        <button type="button" class="what" (click)="openSettings()" [attr.aria-label]="'Réglages de ' + item.title">
          <b-disc [colors]="colors()" [size]="40" [live]="player.playing()" />
          <span class="text">
            <span class="title">{{ item.title }}</span>
            <span class="state">{{ state() }}</span>
          </span>
        </button>
      } @else {
        <p class="empty">{{ home() ? "Touche un cercle pour l'écouter, garde le doigt dessus pour le régler." : 'Rien en cours.' }}</p>
      }
      <button
        type="button"
        class="timer"
        [class.active]="remaining() !== null"
        (click)="ui.timerSheet.set(true)"
        [attr.aria-label]="remaining() === null ? 'Minuterie' : 'Minuterie, encore ' + remainingText()"
      >
        <b-icon name="moon" [size]="18" />
        <span>{{ remaining() === null ? 'Minuterie' : remainingText() }}</span>
      </button>
      @if (player.current()) {
        <button type="button" class="play" (click)="player.toggle()" [attr.aria-label]="player.playing() ? 'Pause' : 'Lecture'">
          <b-icon [name]="player.playing() ? 'pause' : 'play'" [size]="24" />
        </button>
      }
    </div>
    <b-timer-sheet />
  `,
  styles: `
    .bar {
      display: flex;
      align-items: center;
      gap: 4px;
      height: var(--bar);
      max-width: 640px;
      margin: 0 auto;
      padding: 0 12px 0 16px;
    }
    .what {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 12px;
      text-align: left;
      height: 100%;
    }
    .text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .title {
      font-size: 16px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .state {
      font-size: 13px;
      color: var(--ink-3);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .empty {
      flex: 1;
      margin: 0;
      color: var(--ink-3);
      font-size: 14px;
      line-height: 1.35;
    }
    .timer {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 40px;
      justify-content: center;
      padding: 0 12px 0 10px;
      border-radius: 20px;
      background: var(--panel);
      color: var(--ink-2);
      font-size: 14px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .timer.active {
      color: var(--ink);
    }
    .play {
      width: 48px;
      height: 48px;
      margin-left: 4px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--primary);
      color: var(--on-primary);
    }
  `,
})
export class PlayerBar {
  protected readonly player = inject(PlayerService);
  protected readonly ui = inject(UiService);
  private readonly router = inject(Router);
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd)), {
    initialValue: null,
  });
  protected readonly home = computed(() => {
    this.url();
    return this.router.url.split('?')[0] === '/';
  });

  protected readonly colors = computed(() => layerColors(this.player.current()?.layers ?? []));

  protected readonly remaining = computed(() => this.player.timerRemaining(this.ui.now()));
  protected readonly remainingText = computed(() => {
    const r = this.remaining();
    return r === null ? '' : formatDuration(r);
  });

  protected readonly state = computed(() => {
    const item = this.player.current();
    if (!item) return '';
    const playing = this.player.playing();
    const end = this.player.timerEnd();
    if (playing && end !== null) return `Arrêt vers ${formatClock(end)}`;
    if (item.kind === 'atelier') return playing ? 'Atelier, en cours' : 'Atelier, en pause';
    if (item.kind === 'demo') return playing ? 'Leçon, en cours' : 'Leçon, en pause';
    return playing ? 'En cours' : 'En pause';
  });

  protected openSettings(): void {
    const item = this.player.current();
    if (!item) return;
    if (item.kind === 'sound') this.ui.soundSheet.set(item.id);
    else if (item.kind === 'atelier') void this.router.navigateByUrl('/atelier');
  }
}
