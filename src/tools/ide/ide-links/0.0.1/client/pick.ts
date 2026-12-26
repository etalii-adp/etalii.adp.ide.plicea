/* What the template pick.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { LinkableDocument, LinkableItem } from '../../../../../core/client/common/tool/kit';
import { useState } from 'preact/hooks';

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
): Array<{ picked: Picked; said: string; under: string }> {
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

/* what ProjectPicker is drawn with (useProjectPicker) */
export interface DrawnProjectPicker {
  query: string;
  ask: Dispatch<StateUpdater<string>>;
  mark: Dispatch<StateUpdater<number>>;
  found: Array<{ picked: Picked; said: string; under: string }>;
  marked: number;
  take: (line: { picked: Picked; said: string; under: string } | undefined) => void;
  asks: string;
  done: () => void;
}

/* what ProjectPicker shows and what its events do, worked out before it is drawn */
export function useProjectPicker({
  documents,
  offered = () => true,
  start = '',
  asks = 'Search for a document or an item',
  choose,
  done,
}: {
  documents: readonly LinkableDocument[];
  offered?: (document: LinkableDocument, item: LinkableItem) => boolean;
  start?: string;
  asks?: string;
  choose: (picked: Picked) => void;
  done: () => void;
}): DrawnProjectPicker {
  const [query, ask] = useState(start);
  const [at, mark] = useState(0);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = linesOf(documents, offered)
    .filter(line => words.every(word => line.said.includes(word)))
    .slice(0, SHOWN);
  const marked = Math.min(at, found.length - 1);
  const take = (line: (typeof found)[number] | undefined): void => {
    if (!line) {
      return;
    }
    done();
    choose(line.picked);
  };
  return { query, ask, mark, found, marked, take, asks, done };
}
