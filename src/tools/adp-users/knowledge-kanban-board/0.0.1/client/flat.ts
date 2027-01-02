/* The description of an item as its card says it: the words of its Markdown in one line, without what sets them apart.
   The card shows as much of it as three lines hold (view.css). */
import type { Nodes } from 'mdast';
import { useMemo } from 'preact/hooks';
import { treeOf } from '../../../../base/library-markdown/0.0.1/client/public';

/* what stands on a line of its own: a space sets it apart once they are one line, and a dot in the middle where it is a
   step, a cell or a heading that ends without a sign of its own */
const BLOCKS = new Set(['paragraph', 'heading', 'listItem', 'code', 'blockquote', 'tableCell', 'break']);
const SHORT = new Set(['heading', 'listItem', 'tableCell']);
const ENDED = /[.!?:;,…]$/;

function words(node: Nodes): string {
  if (node.type === 'html' || node.type === 'yaml') {
    return '';
  }
  const said =
    'value' in node && typeof node.value === 'string'
      ? node.value
      : node.type === 'image'
        ? (node.alt ?? '')
        : 'children' in node
          ? (node.children as Nodes[]).map(words).join('')
          : '';
  const own = said.trim();
  if (SHORT.has(node.type) && own && !ENDED.test(own)) {
    return `${own} · `;
  }
  return BLOCKS.has(node.type) ? `${said} ` : said;
}
/* more than three lines of a card hold, however wide it is */
const MOST = 400;
export const flatOf = (markdown: string): string =>
  words(treeOf(markdown))
    .replace(/\s+/g, ' ')
    .replace(/ (· )?$/, '')
    .trim()
    .slice(0, MOST);
/** The same, worked out again only once the description changes. */
export const useFlat = (markdown = ''): string => useMemo(() => flatOf(markdown), [markdown]);
