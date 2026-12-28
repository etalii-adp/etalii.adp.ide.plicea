/* What the Properties say of an HTML document (spec 107, FR-022): its title, the outline of its headings, each
   bringing its heading into sight, and the number of its words. They are read from its text without a reader of
   HTML, which is loaded with the tool. */
import type { Item, PropGroup, PropRow, ToolHost } from '../../../../../core/client/common/tool/kit';
import { nth, present } from '../../../../../core/platform/present';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
/* a text without its tags, each replaced by what is given: what stands before a > goes from the first < of it on */
const withoutTags = (html: string, by: string): string => {
  const parts = html.split('>');
  const last = parts.pop() ?? '';
  return parts.map(part => (part.includes('<') ? part.slice(0, part.indexOf('<')) + by : part + '>')).join('') + last;
};
const plain = (html: string): string =>
  withoutTags(html, '').replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_all, name: string) =>
    present(ENTITIES[name], 'ENTITIES[name]'),
  );
const body = (text: string): string =>
  text.replace(/<(script|style|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

export const headingsOf = (text: string): Array<{ level: number; words: string }> =>
  [...body(text).matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)].map(match => ({
    level: Number(match[1]),
    words: plain(nth(match, 2)).replace(/\s+/g, ' ').trim(),
  }));

export const wordsOf = (text: string): number =>
  plain(withoutTags(body(text), ' '))
    .split(/\s+/)
    .filter(word => /[\p{L}\p{N}]/u.test(word)).length;

const titleOf = (text: string): string => plain(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(text)?.[1] ?? '').trim();

/* brings the heading of that number into sight in the designer, where it shows */
const shown = (index: number): void => {
  const heading = document.querySelectorAll<HTMLElement>('.rich-doc .rich-block[data-type=heading]')[index];
  heading?.scrollIntoView({ block: 'start', behavior: 'smooth' });
};

/* the outline shows this many headings at most; a longer one says how many more there are */
const OUTLINE = 100;
/* what was read of the last text, so that a large document is not read again at every redraw */
let counted: { text: string; title: string; words: number; headings: Array<{ level: number; words: string }> } | null =
  null;

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const text = host.hierarchy.doc<string>(item);
  if (typeof text !== 'string') {
    return false;
  }
  if (counted?.text !== text) {
    counted = { text, title: titleOf(text), words: wordsOf(text), headings: headingsOf(text) };
  }
  const { title, words, headings } = counted;
  return [
    'HTML',
    [
      ['Title', title || '(none)'],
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
