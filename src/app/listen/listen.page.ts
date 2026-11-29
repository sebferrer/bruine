import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { LibraryService } from '../core/library.service';
import { PlayerService } from '../core/player.service';
import { AMBIANCES, COLOR_SOUNDS, layerColors, Sound } from '../core/sounds';
import { DEFAULT_TABS, ListenTab, StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { Illustration } from '../ui/illustration';
import { NoiseDisc } from '../ui/noise-disc';
import { Slide } from '../ui/slide';
import { warmTextures } from '../ui/texture';

const LONG_PRESS_MS = 550;

@Component({
  selector: 'b-listen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, RouterLink, NgTemplateOutlet, Icon, Slide, Illustration],
  templateUrl: './listen.page.html',
  styleUrl: './listen.page.css',
})
export class ListenPage {
  protected readonly library = inject(LibraryService);
  protected readonly player = inject(PlayerService);
  protected readonly i18n = inject(I18nService);
  private readonly store = inject(StoreService);
  private readonly ui = inject(UiService);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Tous les cercles ont la même taille : seuls la teinte et le grain distinguent les sons. */
  protected readonly discSize = 112;
  protected readonly colorSounds = COLOR_SOUNDS;
  protected readonly ambiances = AMBIANCES;
  protected readonly tabs = this.store.tabs;

  private readonly askedTab = toSignal(this.route.queryParamMap.pipe(map((q) => q.get('tab') as ListenTab | null)));
  protected readonly tab = computed(() => this.ui.listenTab() ?? this.defaultTab());

  private pressTimer: ReturnType<typeof setTimeout> | null = null;
  private longPressed = false;

  constructor() {
    // Un onglet demandé dans l'adresse (retour de l'atelier après un enregistrement) l'emporte
    effect(() => {
      const asked = this.askedTab();
      if (asked && DEFAULT_TABS.includes(asked)) untracked(() => this.ui.listenTab.set(asked));
    });
    // Sur un écran étroit, la rangée d'onglets défile : l'onglet choisi doit rester visible
    afterRenderEffect(() => {
      const row = this.host.nativeElement.querySelector<HTMLElement>('.tabs');
      const button = row?.querySelector<HTMLElement>(`#tab-${this.tab()}`);
      if (!row || !button) return;
      const r = row.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      if (b.right > r.right) row.scrollLeft += b.right - r.right + 8;
      else if (b.left < r.left) row.scrollLeft -= r.left - b.left + 8;
    });
    // Les cercles des autres onglets se préparent pendant les temps morts : changer d'onglet reste instantané
    afterNextRender(() => {
      const sounds = [...COLOR_SOUNDS, ...AMBIANCES, ...this.library.mine()];
      warmTextures(sounds.flatMap((s) => layerColors(s.layers).map((p) => [{ ...p, weight: 1 }])));
    });
  }

  /** Le premier onglet de l'ordre choisi qui contient quelque chose. */
  private defaultTab(): ListenTab {
    const order = this.store.tabs();
    return (
      order.find((t) => (t === 'favorites' ? this.library.favorites().length > 0 : t === 'mine' ? this.library.mine().length > 0 : true)) ??
      'colors'
    );
  }

  protected select(tab: ListenTab): void {
    this.ui.listenTab.set(tab);
  }

  protected colorsOf(sound: Sound) {
    return layerColors(sound.layers);
  }

  protected tap(sound: Sound): void {
    if (this.longPressed) {
      this.longPressed = false;
      return;
    }
    this.library.tap(sound);
  }

  protected pressStart(sound: Sound): void {
    this.pressEnd();
    this.longPressed = false;
    this.pressTimer = setTimeout(() => {
      this.longPressed = true;
      this.ui.soundSheet.set(sound.id);
    }, LONG_PRESS_MS);
  }

  protected pressEnd(): void {
    if (this.pressTimer) clearTimeout(this.pressTimer);
    this.pressTimer = null;
  }
}
