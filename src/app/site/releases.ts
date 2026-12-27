import { Localized } from './localized';

/** A version of the app, as it appears on the /updates page of the site. */
export interface Release {
  /** Without the "v": '0.1.0'. The most recent one must match VERSION (about.page.ts). */
  version: string;
  /** Release date, YYYY-MM-DD. */
  date: string;
  /** One sentence per change, in the same order in both languages. */
  notes: Localized<string[]>;
}

/**
 * The changelog, from the most recent version to the oldest. To announce a version: add an entry at the top.
 * A test (tests/unit/site.spec.ts) checks the order, the dates and both languages.
 */
export const RELEASES: Release[] = [
  {
    version: '0.1.0',
    date: '2026-12-02',
    notes: {
      en: [
        'First version of Bruine.',
        'Nine colors of noise and fourteen ambiences, computed live on the device, with no loop.',
        'A studio to layer noises, filter them and choose how each one is made, with the spectrum of the mix shown live.',
        'Mixes can be saved, exported as WAV files and shared with a link.',
        'A sleep timer that lowers the sound gently, and a night screen.',
        'In the Android app, the sound keeps playing with the screen off.',
        'Backup of mixes and favorites to a file.',
        'Light and dark themes.',
        'Available in English, French, German, Spanish, Italian, Brazilian Portuguese and Japanese.',
      ],
      fr: [
        'Première version de Bruine.',
        'Neuf couleurs de bruit et quatorze ambiances, calculées en direct sur l\'appareil, sans boucle.',
        'Un atelier pour superposer des bruits, les filtrer et choisir comment chacun est fabriqué, avec le spectre du mélange en direct.',
        'Les mélanges s\'enregistrent, s\'exportent en WAV et se partagent par un lien.',
        'Une minuterie qui baisse le son en douceur, et un écran de nuit.',
        'Dans l\'appli Android, le son continue écran éteint.',
        'Sauvegarde des mélanges et des favoris dans un fichier.',
        'Thème clair ou sombre.',
        'Disponible en français, anglais, allemand, espagnol, italien, portugais du Brésil et japonais.',
      ],
    },
  },
];
