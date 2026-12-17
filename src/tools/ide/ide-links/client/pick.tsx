/* The list that picks a document or an item of the project by what is typed (Peter, 2026-12-16): the one picker of @,
   in the title of a new row of a knowledge table and in the question to the agent. Every document of the project is
   in it as itself, with the items of its document that can be linked under it (ContentStore.linkables), each with the
   names above it and its document. What is typed searches them all; the arrows move through the lines, Enter or a
   press chooses one, and Escape or Tab closes the list. A tool draws it in a popup of its own. */
import { type VNode } from 'preact';
import { useState } from 'preact/hooks';
import type { LinkableDocument, LinkableItem } from '../../../../core/client/common/tool/kit';
import { ico } from '../../ide-symbols/client/public';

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
const SHOWN = 60;
const ITSELF = '@';

/* every line of the list, the documents first in the order of the project and each with its items under it */
function linesOf(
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

/** The list of @: the documents and items of the project that offered keeps, searched by what is typed, which starts
    as start. choose is told the one that is chosen; done closes the list. */
export const ProjectPicker = ({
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
}): VNode => {
  const [query, ask] = useState(start);
  const [at, mark] = useState(0);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = linesOf(documents, offered)
    .filter(line => words.every(word => line.said.includes(word)))
    .slice(0, SHOWN);
  const marked = Math.min(at, found.length - 1);
  const take = (line: (typeof found)[number] | undefined): void => {
    if (!line) return;
    done();
    choose(line.picked);
  };
  return (
    <div class="menu lk-pick" role="listbox" aria-label={asks}>
      <div class="lk-pick-q">
        {ico('search', 'c-muted')}
        <input
          id="lk-pick-q"
          placeholder={asks}
          aria-label={asks}
          autocomplete="off"
          ref={field => field?.focus()}
          value={query}
          onInput={event => {
            ask(event.currentTarget.value);
            mark(0);
          }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              mark((marked + step + found.length) % Math.max(found.length, 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              take(found[marked]);
            } else if (event.key === 'Escape' || event.key === 'Tab') {
              event.preventDefault();
              event.stopPropagation();
              done();
            }
          }}
        />
      </div>
      {found.map((line, place) => (
        <button
          key={`${line.picked.itemId}\n${line.picked.key}`}
          type="button"
          class={'mi' + (place === marked ? ' open' : '')}
          role="option"
          data-pick={`${line.picked.itemId} ${line.picked.key}`}
          onPointerEnter={() => mark(place)}
          /* a press on a line leaves the focus in the search */
          onMouseDown={event => event.preventDefault()}
          onClick={event => {
            event.stopPropagation();
            take(line);
          }}
        >
          {ico(line.picked.whole ? 'file' : 'target', 'c-muted')}
          <span class="lk-pick-name">{line.picked.name || 'Untitled'}</span>
          {line.under ? <span class="lk-pick-under">{line.under}</span> : ''}
        </button>
      ))}
      {found.length ? '' : <div class="mhead">Nothing found</div>}
    </div>
  );
};
