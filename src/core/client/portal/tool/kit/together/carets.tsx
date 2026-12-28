/* The others in a shared text document (etalii.adp spec 107, FR-037, research R7): where each participant's caret and
   selection are, in their colour with their name, in the rich views of the Markdown and the HTML document. A page says
   where its own caret is as the `live` of what it reports, written as one line ({ block, from, to }, offsets in the
   text of that block of the rich view); the others' are drawn over the block they are in. */
import type { VNode } from 'preact';
import type { Collaborator } from '../../../../contract/contract';
import { useCarets } from './carets';

/* The carets of the others that are in one block, drawn over it: a bar where the caret is, a band over what is
   selected, and the name. Drawn after the block, as its sibling in its row. */
export const Carets = (props: { index: number; others: readonly Collaborator[] }): VNode | null => {
  const { host, here } = useCarets(props);

  return here.length ? <div class="rich-carets" ref={host} aria-hidden="true" /> : null;
};
