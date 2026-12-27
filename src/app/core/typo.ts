/**
 * French typography at display time: non-breaking spaces before colons and closing quotation marks, narrow
 * ones before ; ! ?, and a number never separated from its unit or its thousands. Avoids, for example, a lone
 * ":" or "Hz" at the start of a line.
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

/** Same thing on HTML, without touching the tags or their attributes. */
export function typoHtml(html: string): string {
  return html
    .split(/(<[^>]+>)/)
    .map((part) => (part.startsWith('<') ? part : typo(part)))
    .join('');
}
