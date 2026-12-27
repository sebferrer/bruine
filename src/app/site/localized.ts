/**
 * Site content written in English and French (release notes, legal pages). The other interface languages read
 * the English one: translating these texts into seven languages for every version would cost too much.
 */
export interface Localized<T> {
  en: T;
  fr: T;
}

export type ContentLang = keyof Localized<unknown>;

/** The language in which to show some content, for a given interface language. */
export function contentLang(lang: string): ContentLang {
  return lang === 'fr' ? 'fr' : 'en';
}
