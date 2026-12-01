import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { BackupService } from '../core/backup.service';
import { isNative, Playback } from '../core/native-playback';
import { ListenTab, StoreService, Theme } from '../core/store.service';
import { I18nService, Language, LANGUAGES } from '../i18n/i18n.service';
import { WEB_SITE } from '../platform';
import { GetApp } from '../ui/get-app';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { Slide } from '../ui/slide';

export const VERSION = '0.1.0';

/** Réglages : apparence, langue, volume, ordre des onglets, lecture écran éteint, et d'où vient l'appli. */
@Component({
  selector: 'b-about',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GetApp, Icon, Sheet, Slide],
  template: `
    <h1 class="page-title">{{ i18n.t('settings.title') }}</h1>

    <section>
      <h2 class="section-title">{{ i18n.t('settings.appearance') }}</h2>
      <div class="segmented" bSlide role="radiogroup" [attr.aria-label]="i18n.t('settings.appearance')">
        @for (t of themes; track t) {
          <button type="button" role="radio" [attr.aria-checked]="store.theme() === t" (click)="store.theme.set(t)">
            {{ i18n.t('settings.' + t) }}
          </button>
        }
      </div>
    </section>

    <section>
      <h2 class="section-title">{{ i18n.t('settings.language') }}</h2>
      <button type="button" class="row" (click)="langOpen.set(true)" [attr.aria-label]="i18n.t('settings.language') + ', ' + current().name">
        <img class="flag" [src]="current().flag" alt="" width="30" height="20" />
        <span class="row-text" [attr.lang]="current().id">{{ current().name }}</span>
        <b-icon name="chevron" [size]="20" />
      </button>
    </section>

    <section>
      <h2 class="section-title">{{ i18n.t('settings.volume') }}</h2>
      <button type="button" class="row" role="switch" [attr.aria-checked]="store.showVolume()" (click)="store.showVolume.set(!store.showVolume())">
        <span class="row-text">{{ i18n.t('settings.volumeShow') }}</span>
        <span class="switch" aria-hidden="true"><span class="knob"></span></span>
      </button>
      <p class="small">{{ i18n.t('settings.volumeHelp') }}</p>
      <p class="small">{{ i18n.t('settings.ceiling') }}</p>
    </section>

    <section>
      <h2 class="section-title">{{ i18n.t('settings.tabs') }}</h2>
      <p>{{ i18n.t('settings.tabsHelp') }}</p>
      <ol class="order" #order>
        @for (tab of store.tabs(); track tab; let first = $first; let last = $last) {
          <li [attr.data-tab]="tab">
            <span class="tab-name">
              @if (tab === 'favorites') {
                <b-icon name="star" [size]="18" />
              }
              {{ i18n.t('listen.tabs.' + tab) }}
            </span>
            <button type="button" class="move" data-dir="-1" [disabled]="first" (click)="move(tab, -1)" [attr.aria-label]="i18n.t('settings.moveUp', { tab: tabName(tab) })">
              <b-icon name="up" [size]="20" />
            </button>
            <button type="button" class="move" data-dir="1" [disabled]="last" (click)="move(tab, 1)" [attr.aria-label]="i18n.t('settings.moveDown', { tab: tabName(tab) })">
              <b-icon name="down" [size]="20" />
            </button>
          </li>
        }
      </ol>
    </section>

    <section>
      <h2 class="section-title">{{ native ? i18n.t('settings.nightTitle') : i18n.t('settings.nightBrowserTitle') }}</h2>
      @if (native) {
        <p>{{ i18n.t('settings.nightNative') }}</p>
        @if (battery(); as b) {
          @if (!b.ignoringOptimizations) {
            <p>{{ i18n.t('settings.nightBattery') }}</p>
            <button type="button" class="btn" (click)="openBattery()">{{ i18n.t('settings.batteryButton') }}</button>
          } @else {
            <p class="ok">{{ i18n.t('settings.batteryOk') }}</p>
          }
          <p class="small">
            {{ i18n.t('settings.nightBrands') }}
            <a class="link" [href]="killUrl(b.manufacturer)" target="_blank" rel="noopener">dontkillmyapp.com</a>
          </p>
        }
      } @else {
        <p>{{ i18n.t('settings.nightBrowser') }}</p>
        @if (web) {
          <b-get-app />
        }
      }
    </section>

    <section>
      <h2 class="section-title">{{ i18n.t('settings.backup') }}</h2>
      <p>{{ i18n.t('settings.backupText') }}</p>
      <div class="backup">
        <button type="button" class="btn" (click)="exportBackup()">{{ i18n.t('settings.backupExport') }}</button>
        <button type="button" class="btn" (click)="file.click()">{{ i18n.t('settings.backupImport') }}</button>
        <input #file type="file" accept=".json,application/json" hidden (change)="importBackup(file)" />
      </div>
      <p class="small backup-status" role="status">{{ backupStatus() }}</p>
    </section>

    <section>
      <h2 class="section-title">{{ i18n.t('settings.about') }}</h2>
      <p>{{ i18n.t('settings.aboutText') }}</p>
      <ul class="credits">
        <li>{{ i18n.t('settings.credits.voss') }}</li>
        <li>{{ i18n.t('settings.credits.kellet') }}</li>
        <li>{{ i18n.t('settings.credits.iso') }}</li>
        <li>{{ i18n.t('settings.credits.colors') }}</li>
        <li>{{ i18n.t('settings.credits.font') }}</li>
      </ul>
      <p class="version">{{ i18n.t('settings.version', { version: version }) }}</p>
    </section>

    <b-sheet [title]="i18n.t('settings.language')" [(open)]="langOpen">
      <ul class="langs" role="radiogroup" [attr.aria-label]="i18n.t('settings.language')">
        @for (l of languages; track l.id) {
          <li>
            <button type="button" role="radio" [attr.aria-checked]="store.lang() === l.id" [disabled]="!l.ready" (click)="pick(l)">
              <img class="flag" [src]="l.flag" alt="" width="30" height="20" />
              <span class="row-text" [attr.lang]="l.id">{{ l.name }}</span>
              @if (!l.ready) {
                <span class="soon">{{ i18n.t('settings.languageSoon') }}</span>
              } @else if (store.lang() === l.id) {
                <b-icon name="check" [size]="20" />
              }
            </button>
          </li>
        }
      </ul>
    </b-sheet>
  `,
  styles: `
    :host { display: block; padding: 18px var(--gutter) 0; }
    section { margin-top: 28px; }
    section p { color: var(--ink-2); font-size: 15px; margin: 10px 0; }
    .segmented { margin-top: 12px; }

    /* Une ligne qui s'ouvre ou s'active : langue, curseur de volume */
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 54px;
      margin-top: 12px;
      padding: 0 12px 0 14px;
      border-radius: 14px;
      background: var(--panel);
      color: var(--ink);
      text-align: left;
    }
    .row-text { flex: 1; font-size: 16px; font-weight: 600; }
    .row b-icon { color: var(--ink-3); }
    /* Les drapeaux (repris de Life Notes) sont dessinés dans un carré, avec leur propre liseré : on recadre en 3:2 */
    .flag {
      flex: none;
      width: 30px;
      height: 20px;
      border-radius: 2px;
      object-fit: cover;
    }

    /* Interrupteur */
    .switch {
      flex: none;
      position: relative;
      width: 46px;
      height: 28px;
      border-radius: 14px;
      background: var(--ink-4);
      transition: background 0.2s;
    }
    .knob {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
      transition: transform 0.25s cubic-bezier(0.3, 0.7, 0.2, 1), background 0.2s;
    }
    :host-context([data-theme='dark']) .knob { background: var(--ink); }
    [aria-checked='true'] .switch { background: var(--primary); }
    [aria-checked='true'] .knob,
    :host-context([data-theme='dark']) [aria-checked='true'] .knob { transform: translateX(18px); background: var(--on-primary); }

    .order { list-style: none; margin: 10px 0 0; padding: 0; border-radius: 14px; background: var(--panel); overflow: hidden; }
    /* Un fond plein par ligne : pendant l'animation, la ligne qui passe recouvre proprement l'autre */
    .order li { display: flex; align-items: center; gap: 4px; min-height: 52px; padding: 0 6px 0 14px; background: var(--panel); }
    .order li + li { border-top: 1px solid var(--line); }
    .tab-name { flex: 1; display: inline-flex; align-items: center; gap: 8px; font-weight: 600; }
    .move { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; color: var(--ink-2); }
    .move:disabled { opacity: 0.3; cursor: default; }

    .langs { list-style: none; margin: 0; padding: 0; }
    .langs button {
      display: flex;
      align-items: center;
      gap: 14px;
      width: 100%;
      min-height: 56px;
      padding: 0 8px;
      border-radius: 12px;
      color: var(--ink);
      text-align: left;
    }
    .langs button[aria-checked='true'] { background: var(--panel); }
    .langs button:disabled { cursor: default; }
    .langs button:disabled .flag, .langs button:disabled .row-text { opacity: 0.45; }
    .soon { font-size: 13px; color: var(--ink-3); }

    .small { font-size: 14px; }
    .ok { color: var(--ink); }
    .credits { margin: 10px 0 0; padding-left: 18px; color: var(--ink-2); font-size: 14px; }
    .credits li + li { margin-top: 4px; }
    .version { font-size: 13px; color: var(--ink-3); }
    .backup { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 12px; }
    .backup-status:empty { display: none; }
  `,
})
export class AboutPage implements OnInit {
  protected readonly store = inject(StoreService);
  protected readonly i18n = inject(I18nService);
  private readonly injector = inject(Injector);
  private readonly orderList = viewChild<ElementRef<HTMLOListElement>>('order');

  protected readonly native = isNative();
  protected readonly web = WEB_SITE;
  protected readonly version = VERSION;
  protected readonly languages = LANGUAGES;
  protected readonly themes: Theme[] = ['light', 'dark'];
  protected readonly battery = signal<{ ignoringOptimizations: boolean; manufacturer: string } | null>(null);
  protected readonly langOpen = signal(false);
  private readonly backups = inject(BackupService);
  protected readonly backupStatus = signal('');
  protected readonly current = computed(() => LANGUAGES.find((l) => l.id === this.store.lang()) ?? LANGUAGES[0]);

  async ngOnInit(): Promise<void> {
    if (this.native) {
      try {
        this.battery.set(await Playback.batteryStatus());
      } catch {
        // Plugin absent : on n'affiche pas le bloc batterie
      }
    }
  }

  protected pick(language: Language): void {
    if (!language.ready) return;
    this.store.lang.set(language.id);
    this.langOpen.set(false);
  }

  protected tabName(tab: ListenTab): string {
    return this.i18n.t(`listen.tabs.${tab}`);
  }

  /**
   * Monte ou descend un onglet. Les lignes glissent jusqu'à leur nouvelle place (technique FLIP :
   * on note les positions avant, on change l'ordre, puis on anime depuis l'ancienne position).
   */
  protected move(tab: ListenTab, delta: -1 | 1): void {
    const list = this.orderList()?.nativeElement;
    const before = new Map<string, number>();
    list?.querySelectorAll<HTMLElement>('li[data-tab]').forEach((li) => before.set(li.dataset['tab']!, li.getBoundingClientRect().top));
    this.store.moveTab(tab, delta);
    afterNextRender(
      () => {
        if (!list) return;
        // Le bouton touché a bougé avec sa ligne : on lui rend le focus (ou à son voisin s'il est grisé)
        const row = list.querySelector<HTMLElement>(`li[data-tab="${tab}"]`);
        const same = row?.querySelector<HTMLButtonElement>(`button[data-dir="${delta}"]`);
        const other = row?.querySelector<HTMLButtonElement>(`button[data-dir="${-delta}"]`);
        (same && !same.disabled ? same : other)?.focus({ preventScroll: true });
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        list.querySelectorAll<HTMLElement>('li[data-tab]').forEach((li) => {
          const dy = (before.get(li.dataset['tab']!) ?? 0) - li.getBoundingClientRect().top;
          if (Math.abs(dy) < 1) return;
          li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
            duration: 300,
            easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)',
          });
        });
      },
      { injector: this.injector },
    );
  }

  protected async exportBackup(): Promise<void> {
    this.backupStatus.set('');
    try {
      await this.backups.export(this.i18n.t('settings.backupShare'));
    } catch (err) {
      this.backupStatus.set(String((err as Error)?.message ?? err));
    }
  }

  protected async importBackup(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // Une sauvegarde pèse quelques kilo-octets : au-delà de 5 Mo, ce n'en est pas une
    const result = file.size > 5e6 ? null : this.backups.import(await file.text());
    if (!result) this.backupStatus.set(this.i18n.t('settings.backupInvalid'));
    else if (!result.mixes && !result.favorites) this.backupStatus.set(this.i18n.t('settings.backupNothing'));
    else this.backupStatus.set(this.i18n.t('settings.backupDone', { mixes: result.mixes, favorites: result.favorites }));
  }

  protected async openBattery(): Promise<void> {
    await Playback.openBatterySettings();
  }

  protected killUrl(manufacturer: string): string {
    const m = manufacturer.toLowerCase().trim();
    return m ? `https://dontkillmyapp.com/${encodeURIComponent(m)}` : 'https://dontkillmyapp.com';
  }
}
