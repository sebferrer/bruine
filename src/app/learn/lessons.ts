import antiBruit from './lessons/10-anti-bruit.md';
import autresCouleurs from './lessons/09-autres-couleurs.md';
import bruitBlanc from './lessons/04-bruit-blanc.md';
import bruitRose from './lessons/06-bruit-rose.md';
import couleurFrigo from './lessons/12-couleur-du-frigo.md';
import echantillonnage from './lessons/02-echantillonnage.md';
import fourier from './lessons/03-fourier.md';
import leSon from './lessons/01-le-son.md';
import passeBas from './lessons/08-passe-bas.md';
import spectrogramme from './lessons/05-spectrogramme.md';
import steganographie from './lessons/11-steganographie.md';
import voss from './lessons/07-voss-mccartney.md';

export interface Lesson {
  slug: string;
  /** Résumé d'une ligne pour le sommaire. */
  summary: string;
  source: string;
  bonus?: boolean;
}

/** L'ordre suit l'article et la conférence. Le titre est la première ligne de chaque fichier. */
export const LESSONS: Lesson[] = [
  { slug: 'le-son', summary: 'Amplitude et fréquence.', source: leSon },
  { slug: 'echantillonnage', summary: 'Pourquoi 44 100 relevés par seconde.', source: echantillonnage },
  { slug: 'fourier', summary: 'Pourquoi un violon ne sonne pas comme une flûte.', source: fourier },
  { slug: 'bruit-blanc', summary: 'Un tirage au hasard par échantillon.', source: bruitBlanc },
  { slug: 'spectrogramme', summary: 'Voir le son dans le temps.', source: spectrogramme },
  { slug: 'bruit-rose', summary: 'La même énergie dans chaque octave.', source: bruitRose },
  { slug: 'voss-mccartney', summary: 'Seize rangées de hasard pour faire du rose.', source: voss },
  { slug: 'passe-bas', summary: 'Une ligne de calcul pour adoucir un son.', source: passeBas },
  { slug: 'autres-couleurs', summary: 'Brun, bleu, violet et gris.', source: autresCouleurs },
  { slug: 'anti-bruit', summary: 'Une onde inversée contre les graves.', source: antiBruit },
  { slug: 'steganographie', summary: 'Écrire son prénom dans un spectrogramme.', source: steganographie, bonus: true },
  { slug: 'couleur-du-frigo', summary: 'Mesurer la couleur d\'un bruit avec le micro.', source: couleurFrigo, bonus: true },
];

/** Durée de lecture, à 180 mots par minute (les démos en plus). */
export function lessonMinutes(lesson: Lesson): number {
  const words = lesson.source.split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.round(words / 180) + 1);
}

export function lessonTitle(lesson: Lesson): string {
  const first = lesson.source.split(/\r?\n/, 1)[0] ?? '';
  return first.replace(/^#\s*/, '').trim();
}
