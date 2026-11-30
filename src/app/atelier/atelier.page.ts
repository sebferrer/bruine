import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LayerSpec, NOISE_COLORS, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { PlayerService } from '../core/player.service';
import { AMBIANCES, defaultVariant, layerColors, Sound, traceColor, VARIANTS } from '../core/sounds';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { LISTEN_URL } from '../platform';
import { Icon } from '../ui/icon';
import { Illustration } from '../ui/illustration';
import { NoiseDisc } from '../ui/noise-disc';
import { Sheet } from '../ui/sheet';
import { Slide } from '../ui/slide';
import { Spectrum } from '../ui/spectrum';
import { AtelierService } from './atelier.service';
import { EXPORT_RATE, ExportService, exportSize } from './export.service';
import { LayerEditor } from './layer-editor';

const DURATIONS = [1, 5, 10, 20];

@Component({
  selector: 'b-atelier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LayerEditor, NoiseDisc, Spectrum, Sheet, Icon, Slide, Illustration],
  templateUrl: './atelier.page.html',
  styleUrl: './atelier.page.css',
})
export class AtelierPage {
  protected readonly atelier = inject(AtelierService);
  protected readonly player = inject(PlayerService);
  protected readonly library = inject(LibraryService);
  protected readonly i18n = inject(I18nService);
  private readonly exporter = inject(ExportService);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  protected readonly colors = NOISE_COLORS;
  protected readonly durations = DURATIONS;
  protected readonly ambiances = AMBIANCES;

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
  protected readonly confirmReset = signal(false);
  /** Couche dont on choisit la couleur et la façon. */
  protected readonly picking = signal<string | null>(null);
  protected readonly pickedLayer = computed(() => this.atelier.layers().find((l) => l.id === this.picking()));

  protected readonly rateText = `${EXPORT_RATE / 1000} kHz`;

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

  protected variantsOf(layer: LayerSpec): string[] {
    return VARIANTS[this.colorOf(layer)];
  }

  protected setColor(id: string, color: NoiseColor): void {
    this.atelier.updateLayer(id, { source: { kind: 'noise', color, variant: defaultVariant(color) } });
  }

  protected setVariant(id: string, color: NoiseColor, variant: string): void {
    const current = this.pickedLayer()?.source;
    const density = current?.kind === 'noise' ? current.velvetDensity : undefined;
    this.atelier.updateLayer(id, { source: { kind: 'noise', color, variant, velvetDensity: density } });
  }

  protected size(minutes: number): string {
    return this.i18n.megabytes(exportSize(minutes * 60));
  }

  protected togglePlay(): void {
    if (this.player.isCurrent('atelier')) this.player.toggle();
    else this.atelier.play();
  }

  protected startFrom(sound: Sound): void {
    this.atelier.loadFrom(sound, null, this.library.label(sound));
    this.atelier.play();
  }

  /** Enregistrer renvoie sur « Mes mélanges » ; l'atelier est vide, prêt pour le mélange suivant. */
  protected save(): void {
    this.atelier.save();
    this.ui.listenTab.set('mine');
    void this.router.navigateByUrl(LISTEN_URL);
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
        // Le fichier garde le niveau de référence : le volume général ne s'applique qu'à l'écoute
        { layers: this.atelier.playable().layers, master: { gain: 1 } },
        this.exportMinutes() * 60,
        this.atelier.playable().title,
        (p) => this.exportProgress.set(p),
        this.i18n.t('export.share'),
      );
      this.exportOpen.set(false);
    } catch (err) {
      this.exportError.set(String((err as Error)?.message ?? err));
    } finally {
      this.exportProgress.set(null);
    }
  }
}
