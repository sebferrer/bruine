import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PlayerService } from '../core/player.service';
import { layerColors } from '../core/sounds';
import { StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { Slider } from '../ui/slider';
import { TimerSheet } from './timer-sheet';

/**
 * La barre de lecture, en haut de l'écran sur toutes les pages : ce qui joue, la minuterie, lecture/pause,
 * et le volume général de l'appli.
 */
@Component({
  selector: 'b-player-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, Icon, TimerSheet, Slider],
  template: `
    <div class="bar">
      @if (player.current(); as item) {
        <button type="button" class="what" (click)="openSettings()" [attr.aria-label]="i18n.t('player.settingsOf', { name: item.title })">
          <b-disc [colors]="colors()" [size]="40" [live]="player.playing()" />
          <span class="text">
            <span class="title">{{ item.title }}</span>
            <span class="state">{{ state() }}</span>
          </span>
        </button>
      } @else {
        <p class="empty">{{ i18n.t('player.empty') }}</p>
      }
      <button
        type="button"
        class="timer"
        [class.active]="remaining() !== null"
        (click)="ui.timerSheet.set(true)"
        [attr.aria-label]="remaining() === null ? i18n.t('player.timer') : i18n.t('player.timerLeft', { left: remainingText() })"
      >
        <b-icon name="moon" [size]="18" />
        <span>{{ remaining() === null ? i18n.t('player.timer') : remainingText() }}</span>
      </button>
      @if (player.current()) {
        <button
          type="button"
          class="play"
          (click)="player.toggle()"
          [attr.aria-label]="player.playing() ? i18n.t('player.pause') : i18n.t('player.play')"
        >
          <b-icon [name]="player.playing() ? 'pause' : 'play'" [size]="24" />
        </button>
      }
    </div>
    @if (store.showVolume()) {
      <div class="volume">
        <b-icon [name]="player.volume() < 0.01 ? 'mute' : 'sound'" [size]="20" />
        <b-slider
          [compact]="true"
          [label]="i18n.t('player.volume')"
          [value]="player.volume()"
          (valueChange)="player.volume.set($event)"
          [min]="0"
          [max]="1"
          [format]="percent"
        />
      </div>
    }
    <b-timer-sheet />
  `,
  styles: `
    :host {
      display: block;
      max-width: 640px;
      margin: 0 auto;
      padding: 0 8px 2px 16px;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 4px;
      height: 62px;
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
      width: 46px;
      height: 46px;
      margin-left: 4px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--primary);
      color: var(--on-primary);
      flex: none;
    }
    .volume {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 0 10px 4px 0;
      color: var(--ink-3);
    }
    .volume b-slider {
      flex: 1;
    }
  `,
})
export class PlayerBar {
  protected readonly player = inject(PlayerService);
  protected readonly store = inject(StoreService);
  protected readonly ui = inject(UiService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  protected readonly colors = computed(() => layerColors(this.player.current()?.layers ?? []));
  protected readonly percent = (v: number) => this.i18n.percent(v);

  protected readonly remaining = computed(() => this.player.timerRemaining(this.ui.now()));
  protected readonly remainingText = computed(() => {
    const r = this.remaining();
    return r === null ? '' : this.i18n.duration(r);
  });

  protected readonly state = computed(() => {
    const item = this.player.current();
    if (!item) return '';
    const playing = this.player.playing();
    const end = this.player.timerEnd();
    if (playing && end !== null) return this.i18n.t('player.stopsAt', { time: this.i18n.clock(end) });
    if (item.kind === 'atelier') return this.i18n.t(playing ? 'player.atelierPlaying' : 'player.atelierPaused');
    return this.i18n.t(playing ? 'player.playing' : 'player.paused');
  });

  protected openSettings(): void {
    const item = this.player.current();
    if (!item) return;
    if (item.kind === 'sound') this.ui.soundSheet.set(item.id);
    else void this.router.navigateByUrl('/atelier');
  }
}
