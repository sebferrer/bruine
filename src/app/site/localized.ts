/**
 * Un contenu du site écrit en anglais et en français (notes de version, pages légales). Les autres
 * langues de l'interface lisent l'anglais : traduire ces textes en sept langues à chaque version
 * coûterait trop cher.
 */
export interface Localized<T> {
  en: T;
  fr: T;
}

export type ContentLang = keyof Localized<unknown>;

/** La langue dans laquelle afficher un contenu, pour une langue de l'interface. */
export function contentLang(lang: string): ContentLang {
  return lang === 'fr' ? 'fr' : 'en';
}
