import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LayerSpec, NOISE_COLORS, NoiseColor } from '../../dsp/types';
import { PlayerService, sceneOf } from '../core/player.service';
import { AMBIANCES, COLORS, defaultVariant, layerColors, Sound, traceColor, VARIANTS } from '../core/sounds';
import { typo } from '../core/typo';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { Sheet } from '../ui/sheet';
import { Spectrum } from '../ui/spectrum';
import { AtelierService } from './atelier.service';
import { EXPORT_RATE, ExportService, exportSize } from './export.service';
import { LayerEditor } from './layer-editor';

const DURATIONS = [1, 5, 10, 20];

@Component({
  selector: 'b-atelier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LayerEditor, NoiseDisc, Spectrum, Sheet, RouterLink, Icon],
  templateUrl: './atelier.page.html',
  styleUrl: './atelier.page.css',
})
export class AtelierPage {
  protected readonly atelier = inject(AtelierService);
  protected readonly player = inject(PlayerService);
  private readonly exporter = inject(ExportService);

  protected readonly colors = NOISE_COLORS;
  protected readonly colorInfo = COLORS;
  protected readonly durations = DURATIONS;
  protected readonly ambiances = AMBIANCES;
  protected readonly typo = typo;

  protected readonly live = computed(() => this.player.isPlaying('atelier'));
  protected readonly mixColors = computed(() => layerColors(this.atelier.layers()));
  protected readonly hue = computed(() => {
    const main = [...this.mixColors()].sort((a, b) => b.weight - a.weight)[0];
    return main ? traceColor(main.color) : 'ink';
  });

  protected readonly optionsOpen = signal(false);
  protected readonly exportOpen = signal(false);
  protected readonly exportMinutes = signal(5);
  protected readonly exportProgress = signal<number | null>(null);
  protected readonly exportError = signal<string | null>(null);
  protected readonly justSaved = signal(false);
  protected readonly confirmReset = signal(false);
  /** Couche dont on choisit la couleur et la façon. */
  protected readonly picking = signal<string | null>(null);
  protected readonly pickedLayer = computed(() => this.atelier.layers().find((l) => l.id === this.picking()));

  protected disc(color: NoiseColor) {
    return [{ color, weight: 1 }];
  }

  protected colorsOf(sound: Sound) {
    return layerColors(sound.layers);
  }

  protected colorOf(layer: LayerSpec): NoiseColor {
    return layer.source.kind === 'noise' ? layer.source.color : 'grey';
  }

  protected variantOf(layer: LayerSpec): string {
    return layer.source.kind === 'noise' ? layer.source.variant : '';
  }

  protected variantsOf(layer: LayerSpec) {
    return VARIANTS[this.colorOf(layer)];
  }

  protected setColor(id: string, color: NoiseColor): void {
    this.atelier.updateLayer(id, { source: { kind: 'noise', color, variant: defaultVariant(color) } });
  }

  protected setVariant(id: string, color: NoiseColor, variant: string): void {
    this.atelier.updateLayer(id, { source: { kind: 'noise', color, variant } });
  }

  protected size(minutes: number): string {
    const mb = exportSize(minutes * 60) / 1e6;
    return mb < 10 ? `${mb.toFixed(1).replace('.', ',')} Mo` : `${Math.round(mb)} Mo`;
  }

  protected rateText = `${EXPORT_RATE / 1000} kHz`;

  protected togglePlay(): void {
    if (this.player.isCurrent('atelier')) this.player.toggle();
    else this.atelier.play();
  }

  protected startFrom(sound: Sound): void {
    this.atelier.loadFrom(sound, null);
    this.atelier.play();
  }

  protected save(): void {
    this.atelier.save();
    this.justSaved.set(true);
    setTimeout(() => this.justSaved.set(false), 2500);
  }

  protected reset(): void {
    this.atelier.reset();
    this.confirmReset.set(false);
    this.optionsOpen.set(false);
  }

  protected async runExport(): Promise<void> {
    this.exportError.set(null);
    this.exportProgress.set(0);
    try {
      await this.exporter.export(
        sceneOf(this.atelier.playable()),
        this.exportMinutes() * 60,
        this.atelier.playable().title,
        (p) => this.exportProgress.set(p),
      );
      this.exportOpen.set(false);
    } catch (err) {
      this.exportError.set(String((err as Error)?.message ?? err));
    } finally {
      this.exportProgress.set(null);
    }
  }
}
