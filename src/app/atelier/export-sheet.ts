import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core';
import { Scene } from '../../dsp/types';
import { I18nService } from '../i18n/i18n.service';
import { Sheet } from '../ui/sheet';
import { Slider } from '../ui/slider';
import { EXPORT_RATE, ExportService, exportSize } from './export.service';

/** Durée d'un export : de 10 secondes à 10 minutes. */
export const EXPORT_MIN_SECONDS = 10;
export const EXPORT_MAX_SECONDS = 600;

/** La dernière durée choisie, d'un export à l'autre (atelier ou son de l'écran Écouter). */
const lastSeconds = signal(300);

/** Des durées rondes : de 5 en 5 s sous la minute, de 15 en 15 s jusqu'à 5 min, puis de 30 en 30 s. */
export function roundDuration(seconds: number): number {
  const step = seconds < 60 ? 5 : seconds < 300 ? 15 : 30;
  return Math.min(EXPORT_MAX_SECONDS, Math.max(EXPORT_MIN_SECONDS, Math.round(seconds / step) * step));
}

/**
 * Exporter un son en WAV, sur une durée choisie au curseur. Le calcul se fait d'un coup, plus vite que
 * l'écoute ; le fichier est téléchargé (navigateur) ou proposé au partage (Android).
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
  /** Ce qu'on exporte : les couches et les réglages généraux du son, au niveau de référence. */
  readonly scene = input.required<Scene | null>();
  /** Le nom du son, pour le nom du fichier. */
  readonly name = input.required<string>();

  protected readonly min = EXPORT_MIN_SECONDS;
  protected readonly max = EXPORT_MAX_SECONDS;
  protected readonly rateText = `${EXPORT_RATE / 1000} kHz`;
  protected readonly seconds = lastSeconds;
  protected readonly progress = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly round = roundDuration;

  /** « 2 min 30 s, 29 Mo ». */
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
