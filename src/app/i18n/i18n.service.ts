import { computed, effect, EnvironmentProviders, inject, Injectable, isDevMode, provideAppInitializer, Provider } from '@angular/core';
import { provideTransloco, Translation as TranslocoTranslation, TranslocoLoader, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, forkJoin, Observable, of } from 'rxjs';
import { Lang, StoreService } from '../core/store.service';
import { typo } from '../core/typo';
import { de } from './de';
import { en, Translation } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { ja } from './ja';
import { pt } from './pt';

/** Une langue du menu des réglages. Son nom est écrit dans la langue elle-même. */
export interface Language {
  id: Lang;
  name: string;
  /** Drapeau dans public/flags (repris de Life Notes, mêmes langues). */
  flag: string;
  /** Pour les heures (Intl). */
  locale: string;
  /** Traduction disponible. Une langue pas encore prête est affichée, mais pas choisissable. */
  ready: boolean;
}

/** Les sept langues, comme Life Notes. Pour en ajouter une : son dictionnaire, ici, puis dans `Lang`. */
export const LANGUAGES: Language[] = [
  { id: 'en', name: 'English', flag: 'flags/en.svg', locale: 'en-US', ready: true },
  { id: 'fr', name: 'Français', flag: 'flags/fr.svg', locale: 'fr-FR', ready: true },
  { id: 'de', name: 'Deutsch', flag: 'flags/de.svg', locale: 'de-DE', ready: true },
  { id: 'es', name: 'Español', flag: 'flags/es.svg', locale: 'es-ES', ready: true },
  { id: 'it', name: 'Italiano', flag: 'flags/it.svg', locale: 'it-IT', ready: true },
  { id: 'pt', name: 'Português', flag: 'flags/pt.svg', locale: 'pt-BR', ready: true },
  { id: 'ja', name: '日本語', flag: 'flags/ja.svg', locale: 'ja-JP', ready: true },
];

export const LANGS = LANGUAGES.filter((l) => l.ready);

const DICTIONARIES: Record<Lang, Translation> = { en, fr, de, es, it, pt, ja };

/** Virgule décimale (« 3,26 kHz ») dans ces langues, point dans les autres. */
const DECIMAL_COMMA: ReadonlySet<Lang> = new Set<Lang>(['fr', 'de', 'es', 'it', 'pt']);
/** Une espace avant le signe % (« 42 % ») dans ces langues, collé dans les autres. */
const SPACED_PERCENT: ReadonlySet<Lang> = new Set<Lang>(['fr', 'de', 'es']);

/** Les traductions sont dans le code : rien à télécharger, disponibles dès le démarrage, même hors ligne. */
class BundledLoader implements TranslocoLoader {
  getTranslation(lang: string): Observable<TranslocoTranslation> {
    return of((DICTIONARIES[lang as Lang] ?? en) as unknown as TranslocoTranslation);
  }
}

export function provideI18n(): (Provider | EnvironmentProviders)[] {
  return [
    provideTransloco({
      config: {
        availableLangs: LANGS.map((l) => l.id),
        defaultLang: 'en',
        fallbackLang: 'en',
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
        missingHandler: { useFallbackTranslation: true },
      },
      loader: BundledLoader,
    }),
    // Toutes les langues sont chargées avant le premier affichage : translate() répond tout de suite
    provideAppInitializer(() => {
      const transloco = inject(TranslocoService);
      return firstValueFrom(forkJoin(LANGS.map((l) => transloco.load(l.id))));
    }),
  ];
}

/**
 * Point d'entrée des textes de l'appli. `t()` lit la langue courante (un signal) : les gabarits et les
 * `computed` qui l'appellent se mettent à jour d'eux-mêmes quand on change de langue.
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly transloco = inject(TranslocoService);
  private readonly store = inject(StoreService);
  readonly lang = computed(() => this.store.lang());

  constructor() {
    effect(() => {
      const lang = this.lang();
      this.transloco.setActiveLang(lang);
      document.documentElement.lang = lang;
    });
  }

  t(key: string, params?: Record<string, unknown>): string {
    const lang = this.lang();
    const text = this.transloco.translate(key, params, lang);
    return lang === 'fr' ? typo(text) : text;
  }

  private decimal(value: number, digits: number): string {
    const s = value.toFixed(digits).replace(/\.?0+$/, '');
    return DECIMAL_COMMA.has(this.lang()) ? s.replace('.', ',') : s;
  }

  /** Séparateur de liste : « , » ou la virgule japonaise « 、 ». */
  comma(): string {
    return this.lang() === 'ja' ? '、' : ', ';
  }

  list(parts: string[]): string {
    return parts.join(this.comma());
  }

  hz(f: number): string {
    if (f >= 1000) return `${this.decimal(f / 1000, f >= 10000 ? 1 : 2)} kHz`;
    return `${Math.round(f)} Hz`;
  }

  percent(v: number): string {
    return SPACED_PERCENT.has(this.lang()) ? `${Math.round(v * 100)} %` : `${Math.round(v * 100)}%`;
  }

  db(v: number): string {
    const s = this.decimal(Math.abs(v), 1);
    return this.t('effects.perOctave', { value: `${v > 0 ? '+' : v < 0 ? '-' : ''}${s}` });
  }

  /** « 42 min », « 1 h 05 », « 50 s ». */
  duration(ms: number): string {
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) return this.t('units.seconds', { n: seconds });
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) return this.t('units.minutes', { n: minutes });
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m === 0 ? this.t('units.hours', { h }) : this.t('units.hoursMinutes', { h, m: String(m).padStart(2, '0') });
  }

  /** Heure du jour, à la façon de la langue (« 23:40 », « 11:40 PM », « 23時40分 »...). */
  clock(epoch: number): string {
    const locale = LANGUAGES.find((l) => l.id === this.lang())?.locale ?? 'en-US';
    return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(epoch));
  }

  megabytes(bytes: number): string {
    const mb = bytes / 1e6;
    return this.t('units.mb', { n: mb < 10 ? this.decimal(mb, 1) : String(Math.round(mb)) });
  }
}
