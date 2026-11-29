import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { PlayerService } from '../core/player.service';
import { StoreService } from '../core/store.service';
import { formatClock, formatDuration, UiService } from '../core/ui.service';
import { Sheet } from '../ui/sheet';

const CHOICES: { minutes: number; label: string }[] = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 45, label: '45 min' },
  { minutes: 60, label: '1 h' },
  { minutes: 90, label: '1 h 30' },
  { minutes: 120, label: '2 h' },
  { minutes: 240, label: '4 h' },
];

/** Minuterie de sommeil : le son baisse doucement puis s'arrête. */
@Component({
  selector: 'b-timer-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Sheet],
  template: `
    <b-sheet title="Minuterie" [(open)]="ui.timerSheet">
      @if (remaining() !== null) {
        <p class="now">Arrêt dans {{ remainingText() }}@if (player.timerEnd(); as end) {, vers {{ clock(end) }}}</p>
      } @else {
        <p class="now muted">Pas de minuterie&nbsp;: le son joue jusqu'à ce que tu l'arrêtes.</p>
      }
      <div class="chips" role="radiogroup" aria-label="Durée">
        <button type="button" role="radio" [attr.aria-checked]="active() === null" (click)="choose(null)">Sans</button>
        @for (c of choices; track c.minutes) {
          <button
            type="button"
            role="radio"
            [attr.aria-checked]="active() === c.minutes"
            (click)="choose(c.minutes)"
          >
            {{ c.label }}
          </button>
        }
      </div>
      <p class="note">
        Le son baisse doucement pendant les dernières minutes (dix au plus), pour ne pas te réveiller en s'arrêtant.
      </p>
    </b-sheet>
  `,
  styles: `
    .now {
      margin: 0 0 14px;
      font-size: 16px;
      font-variant-numeric: tabular-nums;
    }
    .muted {
      color: var(--ink-2);
    }
    .note {
      margin: 16px 0 0;
      font-size: 14px;
      color: var(--ink-3);
    }
  `,
})
export class TimerSheet {
  protected readonly player = inject(PlayerService);
  protected readonly store = inject(StoreService);
  protected readonly ui = inject(UiService);
  protected readonly choices = CHOICES;

  protected readonly remaining = computed(() => this.player.timerRemaining(this.ui.now()));
  protected readonly remainingText = computed(() => {
    const r = this.remaining();
    return r === null ? '' : formatDuration(r);
  });
  protected readonly active = computed(() => (this.remaining() === null ? null : this.store.lastTimer()));

  protected clock(epoch: number): string {
    return formatClock(epoch);
  }

  protected choose(minutes: number | null): void {
    this.player.setTimer(minutes);
    if (minutes !== null) this.store.lastTimer.set(minutes);
    this.ui.now.set(Date.now());
    this.ui.timerSheet.set(false);
  }
}
