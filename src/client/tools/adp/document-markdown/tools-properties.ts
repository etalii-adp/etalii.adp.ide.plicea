/* What the Properties say of a Markdown document (spec 107, FR-012): the outline of its headings, each bringing its
   heading into sight, and the number of its words. */
import { host } from '../../../common/tool/host';
import type { Item, PropGroup, PropRow } from '../../../common/tool/kit';

/* the headings of a text, by their level and their words, outside its fenced code */
export function headingsOf(text: string): { level: number; words: string }[] {
  const found: { level: number; words: string }[] = [];
  let fence = '';
  for (const line of text.split(/\r?\n/)) {
    const fenced = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenced) {
      if (!fence) fence = fenced[1][0];
      else if (fenced[1][0] === fence) fence = '';
      continue;
    }
    if (fence) continue;
    const heading = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) found.push({ level: heading[1].length, words: heading[2].replace(/[*_`\\]/g, '') });
  }
  return found;
}

/* the words of a text, outside its front matter and its marks */
export const wordsOf = (text: string): number =>
  text
    .replace(/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/, '')
    .replace(/<[^>]*>/g, ' ')
    .split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word)).length;

/* brings the heading of that number into sight in the rich view, where it shows */
const shown = (index: number): void => {
  const heading = document.querySelectorAll<HTMLElement>('.rich-doc .rich-block[data-type=heading]')[index];
  heading?.scrollIntoView({ block: 'start', behavior: 'smooth' });
};

export const properties = (item: Item): PropGroup | false => {
  const text = host.stores.doc<string>(item);
  if (typeof text !== 'string') return false;
  const headings = headingsOf(text);
  return [
    'Markdown',
    [
      ['Words', String(wordsOf(text))],
      ...headings.map((heading, index): PropRow => [
        '\u2003'.repeat(heading.level - 1) + (heading.words || '(empty heading)'),
        { action: 'Show', icon: 'down', run: () => shown(index) },
      ]),
    ],
  ];
};
