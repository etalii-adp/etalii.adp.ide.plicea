/* What the Properties say of a Markdown document (spec 107, FR-012): the outline of its headings, each bringing its
   heading into sight, and the number of its words. */
import type { Item, PropGroup, PropRow, ToolHost } from '../../../../../core/client/common/tool/kit';
import { headingWords } from '../document';
import { nth, present } from '../../../../../core/platform/present';

/* the headings of a text, by their level and their words, outside its fenced code */
export function headingsOf(text: string): Array<{ level: number; words: string }> {
  const found: Array<{ level: number; words: string }> = [];
  let fence = '';
  for (const line of text.split(/\r?\n/)) {
    const fenced = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenced) {
      if (!fence) {
        fence = present(nth(fenced, 1)[0], 'fenced[1][0]');
      } else if (nth(fenced, 1).startsWith(fence)) {
        fence = '';
      }
      continue;
    }
    if (fence) {
      continue;
    }
    const heading = /^ {0,3}(#{1,6})\s+(?!\s)(.*)/.exec(line);
    if (heading) {
      found.push({ level: nth(heading, 1).length, words: headingWords(nth(heading, 2)).replace(/[*_`\\]/g, '') });
    }
  }
  return found;
}

/* the words of a text, outside its front matter and its marks */
export const wordsOf = (text: string): number =>
  text
    .replace(/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/, '')
    .replace(/<[^<>]*>/g, ' ')
    .split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word)).length;

/* brings the heading of that number into sight in the rich view, where it shows */
const shown = (index: number): void => {
  const heading = document.querySelectorAll<HTMLElement>('.rich-doc .rich-block[data-type=heading]')[index];
  heading?.scrollIntoView({ block: 'start', behavior: 'smooth' });
};

/* the outline shows this many headings at most; a longer one says how many more there are */
const OUTLINE = 100;
/* what was counted of the last text, so that a large document is not counted again at every redraw */
let counted: { text: string; words: number; headings: Array<{ level: number; words: string }> } | null = null;

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const text = host.hierarchy.doc<string>(item);
  if (typeof text !== 'string') {
    return false;
  }
  if (counted?.text !== text) {
    counted = { text, words: wordsOf(text), headings: headingsOf(text) };
  }
  const { headings, words } = counted;
  return [
    'Markdown',
    [
      ['Words', String(words)],
      ...headings.slice(0, OUTLINE).map((heading, index): PropRow => [
        '\u2003'.repeat(heading.level - 1) + (heading.words || '(empty heading)'),
        {
          action: 'Show',
          icon: 'down',
          run: () => {
            shown(index);
          },
        },
      ]),
      ...(headings.length > OUTLINE ? [[`and ${headings.length - OUTLINE} more headings`, ''] as PropRow] : []),
    ],
  ];
};
