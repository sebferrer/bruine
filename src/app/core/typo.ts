/**
 * Typographie française à l'affichage : espaces insécables avant les deux-points et les guillemets
 * fermants, fines insécables avant ; ! ?, et un nombre jamais séparé de son unité ni de ses milliers.
 * Évite par exemple un « : » ou un « Hz » seul en début de ligne.
 */
const NBSP = '\u00A0';
const NNBSP = '\u202F';

export function typo(text: string): string {
  return text
    .replace(/ ([:»])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/ ([;!?])/g, `${NNBSP}$1`)
    .replace(/(\d) (\d{3})(?!\d)/g, `$1${NNBSP}$2`)
    .replace(/(\d) (k?Hz|dB|ms|min|h|Mo|%|°)(?![\p{L}\d])/gu, `$1${NBSP}$2`);
}

/** Même chose sur du HTML, sans toucher aux balises ni à leurs attributs. */
export function typoHtml(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith('<') ? part : typo(part)))
    .join('');
}
