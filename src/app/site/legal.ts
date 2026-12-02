/** Un passage d'une page légale : un intertitre facultatif, des paragraphes, puis une liste ou des liens. */
export interface LegalBlock {
  heading?: string;
  text?: string[];
  list?: string[];
  links?: { label: string; href: string }[];
}

/** Une page légale du site (confidentialité, conditions d'utilisation). */
export interface LegalDoc {
  title: string;
  /** Pour les moteurs de recherche. */
  description: string;
  blocks: LegalBlock[];
}

/** L'adresse de contact des pages légales, la même que sur le site de Life Notes. */
export const CONTACT_EMAIL = 'sebastien@sebferrer.fr';
