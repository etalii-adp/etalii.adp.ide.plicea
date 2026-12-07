/* What the Properties say of an HTML document (spec 107, FR-022): its title, the outline of its headings, each
   bringing its heading into sight, and the number of its words. They are read from its text without a reader of
   HTML, which is loaded with the tool. */
import { host } from '../../../common/tool/host';
import type { Item, PropGroup, PropRow } from '../../../common/tool/kit';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
const plain = (html: string): string =>
  html.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_all, name: string) => ENTITIES[name]);
const body = (text: string): string =>
  text.replace(/<(script|style|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

export const headingsOf = (text: string): { level: number; words: string }[] =>
  [...body(text).matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)].map(match => ({
    level: Number(match[1]),
    words: plain(match[2]).replace(/\s+/g, ' ').trim(),
  }));

export const wordsOf = (text: string): number =>
  plain(body(text).replace(/<[^>]*>/g, ' '))
    .split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word)).length;

const titleOf = (text: string): string => plain(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(text)?.[1] ?? '').trim();

/* brings the heading of that number into sight in the designer, where it shows */
const shown = (index: number): void => {
  const heading = document.querySelectorAll<HTMLElement>('.rich-doc .rich-block[data-type=heading]')[index];
  heading?.scrollIntoView({ block: 'start', behavior: 'smooth' });
};

export const properties = (item: Item): PropGroup | false => {
  const text = host.stores.doc<string>(item);
  if (typeof text !== 'string') return false;
  return [
    'HTML',
    [
      ['Title', titleOf(text) || '(none)'],
      ['Words', String(wordsOf(text))],
      ...headingsOf(text).map((heading, index): PropRow => [
        ' '.repeat(heading.level - 1) + (heading.words || '(empty heading)'),
        { action: 'Show', icon: 'down', run: () => shown(index) },
      ]),
    ],
  ];
};
