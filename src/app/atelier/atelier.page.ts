import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LayerSpec, NOISE_COLORS, NoiseColor } from '../../dsp/types';
import { LibraryService } from '../core/library.service';
import { SharedService } from '../core/shared.service';
import { PlayerService } from '../core/player.service';
import { AMBIANCES, defaultVariant, layerColors, Sound, traceColor, VARIANTS } from '../core/sounds';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { LISTEN_URL } from '../platform';
import { Icon } from '../ui/icon';
import { Illustration } from '../ui/illustration';
import { NoiseDisc } from '../ui/noise-disc';
import { Sheet } from '../ui/sheet';
import { Spectrum } from '../ui/spectrum';
import { AtelierService } from './atelier.service';
import { ExportSheet } from './export-sheet';
import { LayerEditor } from './layer-editor';

@Component({
  selector: 'b-atelier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ExportSheet, Icon, Illustration, LayerEditor, NoiseDisc, Sheet, Spectrum],
  templateUrl: './atelier.page.html',
  host: { '(document:keydown)': 'shortcut($event)' },
  styleUrl: './atelier.page.css',
})
export class AtelierPage {
  protected readonly atelier = inject(AtelierService);
  private readonly shared = inject(SharedService);
  protected readonly player = inject(PlayerService);
  protected readonly library = inject(LibraryService);
  protected readonly i18n = inject(I18nService);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  protected readonly colors = NOISE_COLORS;
  protected readonly ambiances = AMBIANCES;

  protected readonly live = computed(() => this.player.isPlaying('atelier'));
  protected readonly mixColors = computed(() => layerColors(this.atelier.layers()));
  protected readonly hue = computed(() => {
    const main = [...this.mixColors()].sort((a, b) => b.weight - a.weight)[0];
    return main ? traceColor(main.color) : 'ink';
  });

  protected readonly optionsOpen = signal(false);
  protected readonly exportOpen = signal(false);
  protected readonly exportScene = computed(() => ({ layers: this.atelier.playable().layers, master: { gain: 1 } }));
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

  protected togglePlay(): void {
    if (this.player.isCurrent('atelier')) this.player.toggle();
    else this.atelier.play();
  }

  protected startFrom(sound: Sound): void {
    this.atelier.loadFrom(sound, null, this.library.label(sound));
    this.atelier.play();
  }

  protected share(): void {
    void this.shared.share(this.atelier.draft().name.trim(), this.atelier.layers());
  }

  /** Ctrl+Z annule, Ctrl+Maj+Z ou Ctrl+Y rétablit. Dans le champ du nom, le texte garde son propre historique. */
  protected shortcut(e: KeyboardEvent): void {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest('input[type=text], textarea')) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) this.atelier.undo();
    else if ((key === 'z' && e.shiftKey) || key === 'y') this.atelier.redo();
    else return;
    e.preventDefault();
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
}
