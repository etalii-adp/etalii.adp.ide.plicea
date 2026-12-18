/* The others in a shared text document (etalii.adp spec 107, FR-037, research R7): where each participant's caret and
   selection are, in their colour with their name, in the rich views of the Markdown and the HTML document. A page says
   where its own caret is as the `live` of what it reports, written as one line ({ block, from, to }, offsets in the
   text of that block of the rich view); the others' are drawn over the block they are in. */
import type { VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Collaborator } from '../contract';
import { type CaretAt, caretOf, placeOf } from './carets';

/* The carets of the others that are in one block, drawn over it: a bar where the caret is, a band over what is
   selected, and the name. Drawn after the block, as its sibling in its row. */
export const Carets = ({ index, others }: { index: number; others: readonly Collaborator[] }): VNode | null => {
  const host = useRef<HTMLDivElement>(null);
  const here = others
    .map(one => ({ one, at: caretOf(one.live) }))
    .filter((there): there is { one: Collaborator; at: CaretAt } => !!there.at && there.at.block === index);
  useLayoutEffect(() => {
    const at = host.current;
    const row = at?.parentElement;
    const block = row?.querySelector<HTMLElement>(':scope > .rich-block');
    if (!at || !row || !block) return;
    at.textContent = '';
    const box = row.getBoundingClientRect();
    for (const { one, at: caret } of here) {
      const length = block.textContent?.length ?? 0;
      const start = placeOf(block, Math.min(caret.from, length));
      const end = placeOf(block, Math.min(caret.to, length));
      const range = document.createRange();
      try {
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
      } catch {
        continue;
      }
      const rects = [...range.getClientRects()];
      const first = rects[0] ?? block.getBoundingClientRect();
      for (const rect of rects.length > 1 || caret.to > caret.from ? rects : []) {
        const band = document.createElement('span');
        band.className = 'rich-caret-band';
        band.style.cssText = `left:${rect.left - box.left}px;top:${rect.top - box.top}px;width:${rect.width}px;height:${rect.height}px;background:${one.colour}`;
        at.append(band);
      }
      const bar = document.createElement('span');
      bar.className = 'rich-caret';
      bar.dataset.name = one.name;
      bar.style.cssText = `left:${first.left - box.left}px;top:${first.top - box.top}px;height:${first.height || 18}px;border-color:${one.colour}`;
      const name = document.createElement('span');
      name.className = 'rich-caret-name';
      name.textContent = one.name;
      name.style.background = one.colour;
      bar.append(name);
      at.append(bar);
    }
  });
  return here.length ? <div class="rich-carets" ref={host} aria-hidden="true" /> : null;
};
