import { marked } from 'marked';
import { typoHtml } from '../core/typo';

/**
 * Une leçon est un fichier Markdown. Une ligne de la forme
 *   ::demo nom clé=valeur clé=valeur
 * insère une démo interactive à cet endroit.
 */
export type LessonBlock =
  | { kind: 'html'; html: string }
  | { kind: 'demo'; name: string; params: Record<string, string> };

const DEMO_LINE = /^::demo\s+([\w-]+)(.*)$/;

export function parseLesson(source: string): { title: string; blocks: LessonBlock[] } {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let title = '';
  if (lines[0]?.startsWith('# ')) {
    title = typoHtml(lines.shift()!.slice(2).trim());
  }
  const blocks: LessonBlock[] = [];
  let buffer: string[] = [];
  const flush = () => {
    const text = buffer.join('\n').trim();
    if (text) blocks.push({ kind: 'html', html: typoHtml(marked.parse(text, { async: false, gfm: true }) as string) });
    buffer = [];
  };
  for (const line of lines) {
    const m = DEMO_LINE.exec(line.trim());
    if (m) {
      flush();
      const params: Record<string, string> = {};
      for (const pair of m[2].trim().split(/\s+/).filter(Boolean)) {
        const [k, v = 'true'] = pair.split('=');
        params[k] = v;
      }
      blocks.push({ kind: 'demo', name: m[1], params });
    } else {
      buffer.push(line);
    }
  }
  flush();
  return { title, blocks };
}
