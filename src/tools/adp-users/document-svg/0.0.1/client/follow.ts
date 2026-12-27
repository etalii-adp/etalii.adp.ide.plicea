/* Where the elements of a drawing went when somebody else changed it: an element is called by its id, and by its place
   where it has none, and one without an id is known again by what the file holds of it and what holds it. */
import { type Followed, type Named, followParts } from '../../../../../core/client/common/tool/kit';
import type { SvgBox } from '../document';
import type { SvgNode } from '../format/read';
import { readOf } from './shared';

export const followElements: Followed<SvgBox> = followParts<SvgBox>(({ text }) => {
  const { byKey, root } = readOf(text).document;
  const holds = ({ parent }: SvgNode): string | undefined => (parent === root ? undefined : parent?.key);
  return [...byKey.values()]
    .filter(node => node !== root)
    .map(node => ({
      element: node.key,
      within: holds(node),
      id: node.key.startsWith('@') ? undefined : node.key,
      says: text.slice(node.element.span.start, node.element.span.end),
    }));
});

/** What is remembered of one element, by where that is now; nothing where it is gone. */
export function movedKey<W extends { readonly key?: string }>(was: W, at: Named['at']): W | null {
  const key = was.key === undefined ? undefined : at(was.key);
  return key === undefined ? null : { ...was, key };
}
