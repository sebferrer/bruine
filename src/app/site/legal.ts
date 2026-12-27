/** A passage of a legal page: an optional subheading, paragraphs, then a list or links. */
export interface LegalBlock {
  heading?: string;
  text?: string[];
  list?: string[];
  links?: { label: string; href: string }[];
}

/** A legal page of the site (privacy, terms of use). */
export interface LegalDoc {
  title: string;
  /** For search engines. */
  description: string;
  blocks: LegalBlock[];
}

/** The contact address of the legal pages, the same as on the Life Notes site. */
export const CONTACT_EMAIL = 'sebastien@sebferrer.fr';
