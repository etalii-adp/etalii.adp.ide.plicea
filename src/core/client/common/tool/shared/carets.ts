/* What the template carets.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { MenuEntry } from '../../popups';
import type { Presence, Doing } from '../contract';

/* what a rich view asks of a collaboration, for the document it shows */
export interface RichTogether {
  /* the entry "Collaborate", where the page offers one */
  offer(): MenuEntry | null;
  presence(): Presence | null;
  watch(changed: () => void): () => void;
  report(what: Doing): void;
  follow(id: string | null): void;
}

/* a caret as it travels */
export interface CaretAt {
  block: number;
  from: number;
  to: number;
}

export const caretLine = (at: CaretAt | null): string | null => (at ? JSON.stringify(at) : null);

/* the caret a line says, where it is one */
export function caretOf(line: string | undefined): CaretAt | null {
  if (!line) return null;
  try {
    const at = JSON.parse(line) as Partial<CaretAt>;
    const whole = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
    return whole(at.block) && whole(at.from) && whole(at.to) ? { block: at.block, from: at.from, to: at.to } : null;
  } catch {
    return null;
  }
}

/* the text node and the offset in it at a place in the text content of an element */
export function placeOf(root: Node, at: number): { node: Node; offset: number } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = at;
  let last: Node | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (left <= length) return { node, offset: left };
    left -= length;
    last = node;
  }
  return last ? { node: last, offset: last.textContent?.length ?? 0 } : { node: root, offset: root.childNodes.length };
}
