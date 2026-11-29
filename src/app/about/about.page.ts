import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isNative, Playback } from '../core/native-playback';
import { StoreService, Theme } from '../core/store.service';
import { Icon } from '../ui/icon';

export const VERSION = '0.1.0';

/** Réglages : apparence, lecture écran éteint, et d'où vient l'appli. */
@Component({
  selector: 'b-about',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <nav class="page-bar">
      <a routerLink="/" class="back"><b-icon name="back" [size]="20" /> Écouter</a>
    </nav>
    <h1 class="page-title">Réglages</h1>

    <section>
      <h2 class="section-title">Apparence</h2>
      <div class="segmented" role="radiogroup" aria-label="Apparence">
        @for (t of themes; track t.id) {
          <button type="button" role="radio" [attr.aria-checked]="store.theme() === t.id" (click)="store.theme.set(t.id)">
            {{ t.name }}
          </button>
        }
      </div>
    </section>

    <section>
      <h2 class="section-title">{{ native ? "Si le son s'arrête la nuit" : 'Écran éteint' }}</h2>
      @if (native) {
        <p>
          Pendant la lecture, une notification reste affichée : c'est elle qui permet au son de continuer quand l'écran
          s'éteint. Certains téléphones arrêtent quand même les applis en arrière-plan pour économiser la batterie.
        </p>
        @if (battery(); as b) {
          @if (!b.ignoringOptimizations) {
            <p>Si le son se coupe pendant la nuit, retire Bruine de l'optimisation de batterie.</p>
            <button type="button" class="btn" (click)="openBattery()">Désactiver l'optimisation de batterie</button>
          } @else {
            <p class="ok">L'optimisation de batterie est déjà désactivée pour Bruine.</p>
          }
          <p class="small">
            Les réglages varient selon les marques.
            <a class="link" [href]="killUrl(b.manufacturer)" target="_blank" rel="noopener">dontkillmyapp.com</a>
            explique quoi faire pour chacune.
          </p>
        }
      } @else {
        <p>
          Dans un navigateur, la lecture peut s'arrêter quand l'écran s'éteint ou quand l'onglet passe en arrière-plan.
          L'appli Android garde le son allumé toute la nuit.
        </p>
      }
    </section>

    <section>
      <h2 class="section-title">À propos</h2>
      <p>
        Bruine fabrique des bruits colorés en direct, sur ton téléphone, sans fichier qui tourne en boucle. L'appli est
        gratuite et ne demande aucun compte. Rien de ce que tu fais ici ne quitte le téléphone.
      </p>
      <p>
        Le volet <a routerLink="/comprendre" class="link">Comprendre</a> reprend l'article et la conférence « La couleur
        des bruits ».
      </p>
      <ul class="credits">
        <li>Voss-McCartney : Richard F. Voss, puis James McCartney</li>
        <li>Filtres de bruit rose : Paul Kellet</li>
        <li>Courbes d'égale sonie : norme ISO 226:2003</li>
        <li>Police : Atkinson Hyperlegible, du Braille Institute (licence OFL)</li>
      </ul>
      <p class="version">Bruine {{ version }}</p>
    </section>
  `,
  styles: `
    :host { display: block; padding: 0 var(--gutter); }
    section { margin-top: 28px; }
    section p { color: var(--ink-2); font-size: 15px; margin: 10px 0; }
    .segmented { margin-top: 12px; }
    .small { font-size: 14px; }
    .ok { color: var(--ink); }
    .credits { margin: 10px 0 0; padding-left: 18px; color: var(--ink-2); font-size: 14px; }
    .credits li + li { margin-top: 4px; }
    .version { font-size: 13px; color: var(--ink-3); }
  `,
})
export class AboutPage implements OnInit {
  protected readonly store = inject(StoreService);
  protected readonly native = isNative();
  protected readonly version = VERSION;
  protected readonly battery = signal<{ ignoringOptimizations: boolean; manufacturer: string } | null>(null);
  protected readonly themes: { id: Theme; name: string }[] = [
    { id: 'light', name: 'Clair' },
    { id: 'dark', name: 'Sombre' },
  ];

  async ngOnInit(): Promise<void> {
    if (this.native) {
      try {
        this.battery.set(await Playback.batteryStatus());
      } catch {
        // Plugin absent : on n'affiche pas le bloc batterie
      }
    }
  }

  protected async openBattery(): Promise<void> {
    await Playback.openBatterySettings();
  }

  protected killUrl(manufacturer: string): string {
    const m = manufacturer.toLowerCase().trim();
    return m ? `https://dontkillmyapp.com/${encodeURIComponent(m)}` : 'https://dontkillmyapp.com';
  }
}
