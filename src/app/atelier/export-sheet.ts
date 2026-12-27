import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { Scene } from '../../dsp/types';
import { I18nService } from '../i18n/i18n.service';
import { Sheet } from '../ui/sheet';
import { Slider } from '../ui/slider';
import { EXPORT_RATE, ExportService, exportSize } from './export.service';

/** Length of an export: from 10 seconds to 10 minutes. */
export const EXPORT_MIN_SECONDS = 10;
export const EXPORT_MAX_SECONDS = 600;

/** The last length chosen, kept from one export to the next (Studio or a sound of the Listen screen). */
const lastSeconds = signal(300);

/** Round lengths: in steps of 5 s below a minute, 15 s up to 5 min, then 30 s. */
export function roundDuration(seconds: number): number {
  const step = seconds < 60 ? 5 : seconds < 300 ? 15 : 30;
  return Math.min(EXPORT_MAX_SECONDS, Math.max(EXPORT_MIN_SECONDS, Math.round(seconds / step) * step));
}

/**
 * Exports a sound as WAV, with a length set by a slider. It is computed in one go, faster than real time; the
 * file is downloaded (browser) or offered for sharing (Android).
 */
@Component({
  selector: 'b-export-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Sheet, Slider],
  template: `
    <b-sheet [title]="i18n.t('export.title')" [(open)]="open">
      <p class="text">{{ i18n.t('export.text', { rate: rateText }) }}</p>
      <b-slider
        [label]="i18n.t('export.duration')"
        [value]="seconds()"
        (valueChange)="seconds.set(round($event))"
        [min]="min"
        [max]="max"
        [log]="true"
        [format]="describe"
      />
      @if (progress() !== null) {
        <div class="progress" role="progressbar" [attr.aria-valuenow]="progress()! * 100" aria-valuemin="0" aria-valuemax="100">
          <span [style.width.%]="progress()! * 100"></span>
        </div>
      }
      @if (error(); as err) {
        <p class="error">{{ i18n.t('export.failed', { error: err }) }}</p>
      }
      <button type="button" class="btn solid wide go" (click)="run()" [disabled]="progress() !== null || !scene()">
        {{ progress() !== null ? i18n.t('export.working') : i18n.t('export.go') }}
      </button>
    </b-sheet>
  `,
  styles: `
    .text {
      margin: -4px 0 12px;
      color: var(--ink-2);
      font-size: 15px;
    }
    .progress {
      height: 4px;
      margin-top: 14px;
      background: var(--track);
      border-radius: 2px;
      overflow: hidden;
    }
    .progress span {
      display: block;
      height: 100%;
      background: var(--ink);
    }
    .error {
      margin: 14px 0 0;
      color: var(--danger);
      font-size: 14px;
    }
    .go {
      margin-top: 20px;
    }
  `,
})
export class ExportSheet {
  protected readonly i18n = inject(I18nService);
  private readonly exporter = inject(ExportService);

  readonly open = model(false);
  /** What is exported: the sound's layers and overall settings, at the reference level. */
  readonly scene = input.required<Scene | null>();
  /** The name of the sound, used for the file name. */
  readonly name = input.required<string>();

  protected readonly min = EXPORT_MIN_SECONDS;
  protected readonly max = EXPORT_MAX_SECONDS;
  protected readonly rateText = `${EXPORT_RATE / 1000} kHz`;
  protected readonly seconds = lastSeconds;
  protected readonly progress = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly round = roundDuration;

  /** "2 min 30 s, 29 MB". */
  protected readonly describe = (value: number) => {
    const total = roundDuration(value);
    const m = Math.floor(total / 60);
    const s = total % 60;
    const parts = [m ? this.i18n.t('units.minutes', { n: m }) : '', s ? this.i18n.t('units.seconds', { n: s }) : ''].filter(Boolean);
    const duration = parts.join(this.i18n.lang() === 'ja' ? '' : ' ');
    return `${duration}${this.i18n.comma()}${this.i18n.megabytes(exportSize(total))}`;
  };

  protected async run(): Promise<void> {
    const scene = this.scene();
    if (!scene) return;
    this.error.set(null);
    this.progress.set(0);
    try {
      await this.exporter.export(scene, this.seconds(), this.name(), (p) => this.progress.set(p), this.i18n.t('export.share'));
      this.open.set(false);
    } catch (err) {
      this.error.set(String((err as Error)?.message ?? err));
    } finally {
      this.progress.set(null);
    }
  }
}
