import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { PlayerService } from '../core/player.service';
import { StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { Slider } from '../ui/slider';

const MAX_MINUTES = 12 * 60;

/**
 * Minuterie de sommeil, réglable à la minute près : un curseur pour aller vite, des boutons heures et
 * minutes (qu'on peut laisser appuyés) pour ajuster. Le son baisse doucement puis s'arrête.
 */
@Component({
  selector: 'b-timer-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Sheet, Slider, Icon],
  template: `
    <b-sheet [title]="i18n.t('timer.title')" [(open)]="ui.timerSheet">
      @if (remaining() !== null) {
        <p class="now">{{ status() }}</p>
      } @else {
        <p class="now muted">{{ i18n.t('timer.none') }}</p>
      }

      <p class="label">{{ i18n.t('timer.stopAfter') }}</p>
      <div class="picker">
        <div class="unit">
          <button type="button" class="step" (pointerdown)="hold(60)" (pointerup)="release()" (pointerleave)="release()" (click)="tapStep(60)" [attr.aria-label]="i18n.t('timer.more', { unit: i18n.t('timer.hours') })">
            <b-icon name="up" [size]="22" />
          </button>
          <span class="value">{{ hours() }}</span>
          <span class="name">{{ i18n.t('timer.hours') }}</span>
          <button type="button" class="step" (pointerdown)="hold(-60)" (pointerup)="release()" (pointerleave)="release()" (click)="tapStep(-60)" [attr.aria-label]="i18n.t('timer.less', { unit: i18n.t('timer.hours') })">
            <b-icon name="down" [size]="22" />
          </button>
        </div>
        <span class="colon">:</span>
        <div class="unit">
          <button type="button" class="step" (pointerdown)="hold(1)" (pointerup)="release()" (pointerleave)="release()" (click)="tapStep(1)" [attr.aria-label]="i18n.t('timer.more', { unit: i18n.t('timer.minutes') })">
            <b-icon name="up" [size]="22" />
          </button>
          <span class="value">{{ minutesPart() }}</span>
          <span class="name">{{ i18n.t('timer.minutes') }}</span>
          <button type="button" class="step" (pointerdown)="hold(-1)" (pointerup)="release()" (pointerleave)="release()" (click)="tapStep(-1)" [attr.aria-label]="i18n.t('timer.less', { unit: i18n.t('timer.minutes') })">
            <b-icon name="down" [size]="22" />
          </button>
        </div>
      </div>

      <b-slider
        [compact]="true"
        [label]="i18n.t('timer.stopAfter')"
        [value]="total()"
        (valueChange)="total.set(round($event))"
        [min]="0"
        [max]="480"
        [format]="durationOf"
      />

      <button type="button" class="btn solid wide go" (click)="start()" [disabled]="total() === 0">
        {{ remaining() === null ? i18n.t('timer.start') : i18n.t('timer.update') }}
      </button>
      @if (remaining() !== null) {
        <button type="button" class="tertiary off" (click)="turnOff()">{{ i18n.t('timer.off') }}</button>
      }
      <p class="note">{{ i18n.t('timer.note') }}</p>
    </b-sheet>
  `,
  styles: `
    .now {
      margin: -4px 0 14px;
      font-size: 16px;
      font-variant-numeric: tabular-nums;
    }
    .muted {
      color: var(--ink-2);
    }
    .label {
      margin: 0 0 4px;
      font-size: 13px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--ink-3);
    }
    :host-context(html:lang(ja)) .label {
      letter-spacing: normal;
    }
    .picker {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 18px;
      margin-bottom: 6px;
    }
    .unit {
      display: flex;
      flex-direction: column;
      align-items: center;
      width: 104px;
    }
    .step {
      display: grid;
      place-items: center;
      width: 64px;
      height: 44px;
      border-radius: 14px;
      color: var(--ink-2);
      touch-action: manipulation;
      user-select: none;
    }
    .step:active {
      background: var(--panel);
    }
    .value {
      font-size: 48px;
      font-weight: 600;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .name {
      font-size: 13px;
      color: var(--ink-3);
    }
    .colon {
      font-size: 40px;
      font-weight: 600;
      color: var(--ink-4);
      margin-bottom: 18px;
    }
    .go {
      margin-top: 14px;
    }
    .off {
      margin-top: 6px;
    }
    .note {
      margin: 10px 0 0;
      font-size: 14px;
      color: var(--ink-3);
    }
  `,
})
export class TimerSheet {
  protected readonly player = inject(PlayerService);
  protected readonly ui = inject(UiService);
  protected readonly i18n = inject(I18nService);
  private readonly store = inject(StoreService);

  /** Durée choisie, en minutes. */
  protected readonly total = signal(this.store.lastTimer() ?? 30);
  protected readonly hours = computed(() => Math.floor(this.total() / 60));
  protected readonly minutesPart = computed(() => String(this.total() % 60).padStart(2, '0'));

  protected readonly remaining = computed(() => this.player.timerRemaining(this.ui.now()));
  protected readonly status = computed(() => {
    const r = this.remaining();
    if (r === null) return '';
    return this.i18n.t('timer.stopsIn', { left: this.i18n.duration(r), time: this.i18n.clock(Date.now() + r) });
  });

  protected readonly durationOf = (m: number) => this.i18n.duration(Math.round(m) * 60_000);
  protected readonly round = Math.round;

  private repeat: ReturnType<typeof setTimeout> | null = null;
  private held = false;

  constructor() {
    // À l'ouverture, on repart de la minuterie en cours, sinon de la dernière choisie
    effect(() => {
      if (!this.ui.timerSheet()) return;
      untracked(() => {
        const r = this.player.timerRemaining(Date.now());
        this.total.set(r !== null ? Math.max(1, Math.round(r / 60_000)) : (this.store.lastTimer() ?? 30));
      });
    });
    inject(DestroyRef).onDestroy(() => this.release());
  }

  private step(delta: number): void {
    this.total.update((t) => Math.min(MAX_MINUTES, Math.max(0, t + delta)));
  }

  /** Un appui long fait défiler la valeur, de plus en plus vite. */
  protected hold(delta: number): void {
    this.release();
    this.held = false;
    let wait = 450;
    const tick = () => {
      this.held = true;
      this.step(delta);
      wait = Math.max(60, wait * 0.8);
      this.repeat = setTimeout(tick, wait);
    };
    this.repeat = setTimeout(tick, wait);
  }

  protected release(): void {
    if (this.repeat) clearTimeout(this.repeat);
    this.repeat = null;
  }

  /** Un simple toucher (pas un appui long, qui a déjà fait défiler) avance d'un cran. */
  protected tapStep(delta: number): void {
    if (this.held) {
      this.held = false;
      return;
    }
    this.step(delta);
  }

  protected start(): void {
    const minutes = this.total();
    if (minutes <= 0) return;
    this.player.setTimer(minutes);
    this.store.lastTimer.set(minutes);
    this.ui.now.set(Date.now());
    this.ui.timerSheet.set(false);
  }

  protected turnOff(): void {
    this.player.setTimer(null);
    this.ui.now.set(Date.now());
    this.ui.timerSheet.set(false);
  }
}
