import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { BackService } from '../core/back.service';
import { PlayerService } from '../core/player.service';
import { layerColors } from '../core/sounds';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { playerState } from './player-state';

/**
 * When the screen is not touched for this long, everything almost goes dark: only the circle remains, very
 * dim.
 */
const DIM_AFTER_MS = 15_000;

/**
 * The night screen, opened by tapping the playback bar: the last screen before falling asleep.
 * Always dark, whatever the theme, and tinted with the color of the sound. A big circle breathes slowly; the
 * name, the timer and the playback button are large. After a few seconds, everything almost goes dark; the
 * first touch lights it up again without triggering anything.
 */
@Component({
  selector: 'b-night-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, Icon],
  template: `
    <dialog
      #dialog
      [class.dim]="dim()"
      [class.playing]="player.playing()"
      (close)="ui.night.set(false)"
      (pointerdown)="touch()"
      (keydown)="wake()"
      [attr.aria-label]="i18n.t('night.label')"
    >
      @if (player.current(); as item) {
        <div class="top">
          <button type="button" class="icon" (click)="ui.night.set(false)" [attr.aria-label]="i18n.t('sheet.close')">
            <b-icon name="down" [size]="28" />
          </button>
          <button type="button" class="icon" (click)="adjust()" [attr.aria-label]="i18n.t('player.settingsOf', { name: item.title })">
            <b-icon name="atelier" [size]="24" />
          </button>
        </div>
        <div class="center">
          <!-- The circle plays or stops the sound, like the playback button (a duplicate for the finger, not
               for the keyboard) -->
          <button type="button" class="breath" tabindex="-1" aria-hidden="true" (click)="player.toggle()">
            <b-disc [colors]="colors()" [size]="discSize" [live]="player.playing()" [halo]="true" />
          </button>
          <h2 class="title">{{ item.title }}</h2>
          <p class="state">{{ state() }}</p>
        </div>
        <div class="controls">
          <button
            type="button"
            class="timer"
            (click)="ui.timerSheet.set(true)"
            [attr.aria-label]="remaining() === null ? i18n.t('player.timer') : i18n.t('player.timerLeft', { left: remainingText() })"
          >
            <b-icon name="moon" [size]="20" />
            <span>{{ remaining() === null ? i18n.t('player.timer') : remainingText() }}</span>
          </button>
          <button
            type="button"
            class="play"
            (click)="player.toggle()"
            [attr.aria-label]="player.playing() ? i18n.t('player.pause') : i18n.t('player.play')"
          >
            <b-icon [name]="player.playing() ? 'pause' : 'play'" [size]="34" />
          </button>
        </div>
      }
      @if (dim()) {
        <!-- Screen dimmed: the first touch lights it up, without pressing a button in the dark -->
        <div class="veil" (click)="wake()" aria-hidden="true"></div>
      }
    </dialog>
  `,
  styles: `
    dialog {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      max-width: none;
      max-height: none;
      margin: 0;
      padding: 0;
      border: 0;
      overflow: hidden;
      color: #e9ebf1;
      background: color-mix(in oklab, var(--tint) calc(var(--tint-on) * 16%), #0a0d14);
      transition: background 3s ease;
    }
    dialog[open] {
      display: grid;
      grid-template-rows: auto 1fr auto;
      animation: arrive 0.35s ease;
    }
    dialog.dim {
      background: color-mix(in oklab, var(--tint) calc(var(--tint-on) * 7%), #05070b);
    }
    dialog::backdrop {
      background: #0a0d14;
    }
    .top {
      display: flex;
      justify-content: space-between;
      padding: max(env(safe-area-inset-top), 10px) 10px 0;
    }
    .icon {
      width: 52px;
      height: 52px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      color: rgb(233 235 241 / 0.75);
    }
    .center {
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 0 24px;
      text-align: center;
    }
    .breath {
      display: grid;
      margin-bottom: 32px;
      border-radius: 50%;
    }
    .breath:active b-disc {
      transform: scale(0.97);
    }
    .playing .breath {
      animation: breathe 10s ease-in-out infinite;
    }
    .breath b-disc {
      filter: brightness(0.86);
      transition: filter 3s ease, transform 0.15s;
    }
    .title {
      margin: 0;
      font-family: var(--display);
      font-variation-settings: 'SOFT' 100;
      font-size: 36px;
      font-weight: 560;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .state {
      margin: 0;
      font-size: 15px;
      color: rgb(233 235 241 / 0.6);
    }
    .controls {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 20px;
      padding: 0 24px calc(max(env(safe-area-inset-bottom), 24px) + 36px);
    }
    .timer {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 54px;
      padding: 0 22px 0 18px;
      border-radius: 27px;
      background: rgb(255 255 255 / 0.08);
      color: rgb(233 235 241 / 0.88);
      font-size: 15px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .play {
      width: 78px;
      height: 78px;
      flex: none;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: #e9ebf1;
      color: #0a0d14;
    }
    .top,
    .title,
    .state,
    .controls {
      transition: opacity 3s ease;
    }
    .dim .top,
    .dim .controls {
      opacity: 0.06;
    }
    .dim .title,
    .dim .state {
      opacity: 0.22;
    }
    .dim .breath b-disc {
      filter: brightness(0.5) saturate(0.85);
    }
    .veil {
      position: absolute;
      inset: 0;
      z-index: 2;
    }
    @keyframes breathe {
      0%,
      100% {
        transform: scale(1);
      }
      50% {
        transform: scale(1.045);
      }
    }
    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateY(24px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .playing .breath,
      dialog[open] {
        animation: none;
      }
    }
  `,
})
export class NightScreen {
  protected readonly player = inject(PlayerService);
  protected readonly ui = inject(UiService);
  protected readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly dim = signal(false);
  protected readonly colors = computed(() => layerColors(this.player.current()?.layers ?? []));
  protected readonly state = computed(() => playerState(this.player, this.i18n));
  protected readonly remaining = computed(() => this.player.timerRemaining(this.ui.now()));
  protected readonly remainingText = computed(() => {
    const r = this.remaining();
    return r === null ? '' : this.i18n.duration(r);
  });
  /** The circle takes the space it can, without squeezing the rest on a small screen. */
  protected readonly discSize = Math.round(Math.min(300, window.innerWidth * 0.68, window.innerHeight * 0.4));
  private dimTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const back = inject(BackService);
    let release: (() => void) | null = null;
    effect(() => {
      const open = this.ui.night() && this.player.current() !== null;
      const dialog = this.dialog().nativeElement;
      untracked(() => {
        if (open && !dialog.open) {
          dialog.showModal();
          this.wake();
          // The Android back button returns to the page
          release = back.open(() => this.ui.night.set(false));
        } else if (!open && dialog.open) {
          dialog.close();
        }
        if (!open) {
          this.sleepTimerOff();
          release?.();
          release = null;
        }
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.sleepTimerOff();
      release?.();
    });
  }

  /** Touching the lit screen postpones the dimming; once dimmed, the veil is what lights it up again. */
  protected touch(): void {
    if (!this.dim()) this.wake();
  }

  /** Lights the screen up and restarts the countdown before dimming. */
  protected wake(): void {
    this.dim.set(false);
    this.sleepTimerOff();
    this.dimTimer = setTimeout(() => this.dim.set(true), DIM_AFTER_MS);
  }

  private sleepTimerOff(): void {
    if (this.dimTimer) clearTimeout(this.dimTimer);
    this.dimTimer = null;
  }

  /** Adjusting the sound: leave the night screen for its settings sheet (or the Studio). */
  protected adjust(): void {
    const item = this.player.current();
    this.ui.night.set(false);
    if (!item) return;
    if (item.kind === 'sound') this.ui.soundSheet.set(item.id);
    else void this.router.navigateByUrl(item.kind === 'shared' ? '/shared' : '/studio');
  }
}
