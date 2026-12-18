/* What the template pick.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { LinkableDocument, LinkableItem } from '../../../../core/client/common/tool/kit';

/* what is picked: an item of a document by the document's id and its key there; a document itself has the key @ */
export interface Picked {
  readonly itemId: string;
  readonly key: string;
  readonly name: string;
  /* the name of its document, and whether it is the document itself */
  readonly document: string;
  readonly whole: boolean;
}

/* the most lines the list draws: what is typed narrows it to the rest */
export const SHOWN = 60;

const ITSELF = '@';

/* every line of the list, the documents first in the order of the project and each with its items under it */
export function linesOf(
  documents: readonly LinkableDocument[],
  offered: (document: LinkableDocument, item: LinkableItem) => boolean,
): { picked: Picked; said: string; under: string }[] {
  return documents.flatMap(document =>
    document.items
      .filter(item => offered(document, item))
      .map(item => {
        const whole = item.key === ITSELF;
        const under = whole ? document.path.join(' › ') : [...item.path, document.name].join(' › ');
        return {
          picked: { itemId: document.itemId, key: item.key, name: item.name, document: document.name, whole },
          said: [item.name, item.what ?? '', under].join(' ').toLowerCase(),
          under,
        };
      }),
  );
}
