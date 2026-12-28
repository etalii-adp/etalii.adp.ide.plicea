/* Picks an option or a related row for a cell. */
import { type Choice, type Property, usePicker, useRelatedRows } from '../cells';
import type { VNode } from 'preact';
import { ico } from '../../../../../../ide/ide-symbols/0.0.1/client/public';
import { type Related, type TableShown, typedIn } from '../../parts';
import { LinkIcon } from '../../../../../../ide/ide-links/0.0.1/client/public';
import { rowNamed, shownAs } from '../../../format/query/values';

/* The list a cell opens: a search that has the focus, the lines that hold what is typed, and, where the list makes
   what it does not have, a line that makes what is typed. A list of several stays open and ticks what the cell holds;
   a list of one closes when a line is chosen. The arrows move through the lines, Enter chooses the one that is marked
   and Escape closes the list. */
export const Picker = (props: {
  lines: readonly Choice[];
  /* what the cell holds */
  holds: readonly string[];
  many: boolean;
  /* what the search says while it is empty */
  asks: string;
  /* what the line that leaves the cell empty is called, where the list has one */
  none?: string | undefined;
  choose: (id: string, on: boolean) => void;
  /* makes what was typed, and answers what it made of it; without it, the list makes nothing */
  make?: ((name: string) => Choice | undefined) | undefined;
  done: () => void;
}): VNode => {
  const { query, ask, mark, ticked, offered, marked, take, many, asks, none, done } = usePicker(props);

  return (
    <div class="menu km-choose" role="listbox" aria-multiselectable={many}>
      <div class="km-q">
        {ico('search', 'c-muted')}
        <input
          id="km-q"
          placeholder={asks}
          aria-label={asks}
          autocomplete="off"
          ref={typedIn()}
          value={query}
          onInput={event => {
            ask(event.currentTarget.value);
            mark(0);
          }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              mark((marked + step + offered.length) % Math.max(offered.length, 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              take(offered[marked]);
            } else if (event.key === 'Escape' || event.key === 'Tab') {
              event.preventDefault();
              event.stopPropagation();
              done();
            }
          }}
        />
      </div>
      {offered.map((one, place) => (
        <button
          key={one.kind === 'line' ? one.line.id : one.kind}
          class={'mi' + (place === marked ? ' open' : '')}
          role="option"
          aria-selected={one.kind === 'line' && ticked.includes(one.line.id)}
          data-pick={one.kind === 'line' ? one.line.id : one.kind}
          onPointerEnter={() => {
            mark(place);
          }}
          /* a press on a line leaves the focus in the search, which is typed in again after it */
          onMouseDown={event => {
            event.preventDefault();
          }}
          onClick={event => {
            event.stopPropagation();
            take(one);
          }}
        >
          <span class="lead">{one.kind === 'line' && ticked.includes(one.line.id) ? ico('check') : ''}</span>
          {one.kind === 'none' ? (
            <span>{none}</span>
          ) : one.kind === 'make' ? (
            <>
              <span>Create</span>
              <span class="pill c-muted">{query.trim()}</span>
            </>
          ) : one.line.colour ? (
            <span class={'pill c-' + one.line.colour}>{one.line.label}</span>
          ) : (
            <>
              {one.line.icon ?? ''}
              <span>{one.line.label}</span>
            </>
          )}
        </button>
      ))}
      {offered.length ? '' : <div class="mhead">Nothing found</div>}
    </div>
  );
};

/* The rows a relation names, each as the relation shows it, with the link icon (ide-links) that leads to that row: in this table it is marked, and in
   another table that table opens with it marked. A row that is not there, or whose table is not, shows as what the
   cell names with the mark that it is not found; nothing is marked while the other table is on its way. */
export const RelatedRows = (props: {
  shown: TableShown;
  property: Property;
  related: Related;
  ids: readonly string[];
}): VNode => {
  const { item, doc, lost, shown, property, ids } = useRelatedRows(props);

  return (
    <>
      {ids.map(id => {
        const other = doc && rowNamed(doc, id);
        if (other && item) {
          return (
            <span class="km-rel" data-rel={other.id}>
              <span>{shown.names.row(property, other.id) ?? shownAs(doc, property.shows, other)}</span>
              <LinkIcon
                title={item === shown.item ? 'Go to this row' : `Open ${item.name} at this row`}
                go={() => {
                  if (item === shown.item) {
                    shown.pick(`r.${other.id}`);
                  } else {
                    shown.open(item, `r.${other.id}`);
                  }
                }}
              />
            </span>
          );
        }
        return item && doc === undefined ? (
          ''
        ) : (
          <span class="km-rel km-lost c-muted" data-lost={id} title={lost}>
            {ico('warning')}
            {id}
          </span>
        );
      })}
    </>
  );
};
