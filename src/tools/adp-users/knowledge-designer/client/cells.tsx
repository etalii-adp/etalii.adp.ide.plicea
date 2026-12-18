/* The cells of a knowledge table, each changed in its place by the editor of its type: a text, a number, a date, a
   date and a time and a time are typed over the cell, where Enter keeps what was typed and Escape leaves the cell as
   it was; a checkbox is ticked in place; a selection, a multiple selection, a relation and a link open a list under
   the cell, with a search that has the focus, and a name that is typed there and is no option makes that option and
   chooses it. And the keys of the sheet, which has the roles of a grid: the arrows move between the cells, Enter starts an
   edit, Tab goes to the next cell. What is typed and not kept yet is in the page alone. */
import { h, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import {
  addItem,
  clearCell,
  removeItem,
  setChecked,
  setDate,
  setDateTime,
  setNewOption,
  setNumber,
  setOption,
  setText,
  setTime,
} from './operations';
import { COLOURS, colourOf, typedIn, type Related, type TableShown } from './parts';
import { holdsMany, keyOfRow, listOf, optionName, rowNamed, shownAs, textOf, valueOf } from './query';
import { itemNamed, itemsOf } from './linked';
import { rolledUp } from './rollup';
import { ItemIcon, Leads } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { LinkIcon, ProjectPicker } from '../../../ide/ide-links/client/public';
import {
  type Property,
  type Row,
  ITSELF,
  type Choice,
  opens,
  cellOf,
  LINK_LOST,
  OFFSET,
  momentOf,
  fitHeight,
} from './cells';

/* The list a cell opens: a search that has the focus, the lines that hold what is typed, and, where the list makes
   what it does not have, a line that makes what is typed. A list of several stays open and ticks what the cell holds;
   a list of one closes when a line is chosen. The arrows move through the lines, Enter chooses the one that is marked
   and Escape closes the list. */
const Picker = ({
  lines,
  holds,
  many,
  asks,
  none,
  choose,
  make,
  done,
}: {
  lines: readonly Choice[];
  /* what the cell holds */
  holds: readonly string[];
  many: boolean;
  /* what the search says while it is empty */
  asks: string;
  /* what the line that leaves the cell empty is called, where the list has one */
  none?: string;
  choose: (id: string, on: boolean) => void;
  /* makes what was typed, and answers what it made of it; without it, the list makes nothing */
  make?: (name: string) => Choice | undefined;
  done: () => void;
}): VNode => {
  const [query, ask] = useState('');
  const [at, mark] = useState(0);
  const [ticked, tick] = useState(holds);
  const [made, add] = useState<readonly Choice[]>([]);
  const asked = query.trim().toLowerCase();
  const every = [...lines, ...made];
  const found = every.filter(line => line.label.toLowerCase().includes(asked));
  const exact = every.some(line => line.label.trim().toLowerCase() === asked);
  /* the lines as they stand under the search: the one that empties the cell, those that were found, the one that makes */
  const offered: readonly ({ kind: 'none' } | { kind: 'line'; line: Choice } | { kind: 'make' })[] = [
    ...(none && !asked && ticked.length ? [{ kind: 'none' as const }] : []),
    ...found.map(line => ({ kind: 'line' as const, line })),
    ...(make && asked && !exact ? [{ kind: 'make' as const }] : []),
  ];
  const marked = Math.min(at, offered.length - 1);
  const take = (one: (typeof offered)[number] | undefined): void => {
    if (!one) return;
    if (one.kind === 'none') {
      for (const id of ticked) choose(id, false);
      done();
    } else if (one.kind === 'make') {
      const line = make?.(query.trim());
      if (!line) return;
      if (!many) return done();
      add([...made, line]);
      tick([...ticked, line.id]);
      ask('');
    } else {
      const on = !ticked.includes(one.line.id);
      if (many || on) choose(one.line.id, on);
      if (!many) return done();
      tick(on ? [...ticked, one.line.id] : ticked.filter(id => id !== one.line.id));
    }
  };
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
          onPointerEnter={() => mark(place)}
          /* a press on a line leaves the focus in the search, which is typed in again after it */
          onMouseDown={event => event.preventDefault()}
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

/* The list of the options of a selection or a multiple selection, under its cell. */
function pickOption(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
  const cell = cellOf(from) ?? from;
  const box = cell.getBoundingClientRect();
  const many = property.type === 'multipleSelection';
  const on = [row.id];
  const options = property.options ?? [];
  shown.host.shell.popup(
    () =>
      h(Picker, {
        lines: options.map(option => ({ id: option.id, label: option.name, colour: colourOf(property, option.id) })),
        holds: listOf(valueOf(row, property)),
        many,
        asks: 'Search for an option, or type a new one',
        none: many ? undefined : 'None',
        choose: (id, chosen) => {
          shown.act(table =>
            many
              ? (chosen ? addItem : removeItem)(table, on, property.id, id)
              : setOption(table, on, property.id, chosen ? id : ''),
          );
        },
        /* an option that is made gets its colour by turns, as one made in the panel of the options does */
        make: name => {
          const colour = COLOURS[options.length % COLOURS.length];
          let id = '';
          const kept = shown.does(table => {
            const outcome = setNewOption(table, on, property.id, name, colour);
            id = outcome.made ?? '';
            return outcome;
          });
          return kept && id ? { id, label: name, colour } : undefined;
        },
        done: () => {
          shown.host.shell.closePopup();
          cell.focus();
        },
      }),
    box.left,
    box.bottom + 2,
  );
}

/* The items of the other documents of the project, under the title of a new row where @ was typed first: what is typed
   after it searches them, and the one that is chosen is what the row is, linked with it (ide-links) and called by its
   name. An item that is linked with a row of this table already is not offered, since one document holds an item
   once. */
function pickExisting(shown: TableShown, row: Row, from: HTMLElement, query: string): void {
  const cell = cellOf(from) ?? from;
  const box = cell.getBoundingClientRect();
  const own = shown.item.id;
  const taken = new Set(shown.doc?.rows.map(one => one.id));
  void shown.host.links.documents().then(documents =>
    shown.host.shell.popup(
      () =>
        h(ProjectPicker, {
          documents,
          offered: (document, item) => document.itemId !== own && (!item.id || !taken.has(item.id)),
          start: query,
          asks: 'Search for an item to add',
          choose: picked =>
            void shown.host.links.link(
              [
                { itemId: own, key: keyOfRow(row) },
                { itemId: picked.itemId, key: picked.key },
              ],
              picked.name,
              1,
            ),
          done: () => {
            shown.host.shell.closePopup();
            cell.focus();
          },
        }),
      box.left,
      box.bottom + 2,
    ),
  );
}

/* The rows a relation names, each as the relation shows it, with the link icon (ide-links) that leads to that row: in this table it is marked, and in
   another table that table opens with it marked. A row that is not there, or whose table is not, shows as what the
   cell names with the mark that it is not found; nothing is marked while the other table is on its way. */
const RelatedRows = ({
  shown,
  property,
  related,
  ids,
}: {
  shown: TableShown;
  property: Property;
  related: Related;
  ids: readonly string[];
}) => {
  const { item, doc } = related;
  const lost = item ? `Not found in ${item.name}` : 'The table of this row is not found';
  return (
    <>
      {ids.map(id => {
        const other = doc && rowNamed(doc, id);
        if (other && doc && item)
          return (
            <span class="km-rel" data-rel={other.id}>
              <span>{shown.names.row(property, other.id) ?? shownAs(doc, property.shows, other)}</span>
              <LinkIcon
                title={item === shown.item ? 'Go to this row' : `Open ${item.name} at this row`}
                go={() => {
                  if (item === shown.item) shown.pick(`r.${other.id}`);
                  else shown.open(item, `r.${other.id}`);
                }}
              />
            </span>
          );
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

/* What a link that names items of a document holds: each item by its name, which opens that document; one that is
   not in it shows as its key with the mark that it is not found, and nothing is marked while the document is not
   read yet. */
const Elements = ({ shown, property, keys }: { shown: TableShown; property: Property; keys: readonly string[] }) => {
  const document = shown.linked.find(one => one.itemId === property.target);
  const item = property.target ? shown.named(property.target) : undefined;
  return (
    <>
      {keys.map(key => {
        const found = itemNamed(shown.linked, property.target, key);
        if (found && item)
          return (
            <span class="km-rel" data-linked={key}>
              <span>{found.name}</span>
              <LinkIcon title={`Open ${item.name}`} go={() => shown.open(item)} />
            </span>
          );
        return document ? (
          <span class="km-rel km-lost c-muted" data-lost={key} title={item ? `Not found in ${item.name}` : LINK_LOST}>
            {ico('warning')}
            {key}
          </span>
        ) : (
          ''
        );
      })}
    </>
  );
};

/* What a relation offers in its list: the rows of the table it names rows of, each as the relation shows it
   (TableProperty.shows); the items of the document it names items of, each by its name and the names above it, by
   its id; or the items of the project. */
function relatedLines(shown: TableShown, property: Property): Choice[] {
  const related = shown.related(property);
  if (related.kind === 'project')
    return shown.linkable.map(item => ({
      id: item.id,
      label: item.name,
      icon: <ItemIcon host={shown.host} item={item} />,
    }));
  if (related.kind === 'items')
    return itemsOf(shown.linked, property.target)
      .filter(item => item.key !== ITSELF)
      .map(item => ({ id: item.id ?? item.key, label: [...item.path, item.name].join(' › ') }));
  const doc = related.doc;
  return (doc?.rows ?? []).map(other => ({
    id: other.id,
    label: doc ? (shown.names.row(property, other.id) ?? shownAs(doc, property.shows, other)) : other.id,
  }));
}

/* The list of what a relation can name, under its cell, searched by what each shows as. A relation that holds one is
   given the one that is chosen; any other ticks what it holds. A name that is typed where it names rows of a table
   makes a row there. */
function pickRelated(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
  const cell = cellOf(from) ?? from;
  const box = cell.getBoundingClientRect();
  const rows = shown.related(property).kind === 'rows';
  const many = holdsMany(property);
  shown.host.shell.popup(
    () =>
      h(Picker, {
        lines: relatedLines(shown, property),
        holds: listOf(valueOf(row, property)),
        many,
        asks: rows ? 'Search for a row, or type a new one' : 'Search for an item',
        none: many ? undefined : 'Nothing',
        choose: (id, chosen) => {
          shown.act(table => (chosen ? addItem : removeItem)(table, [row.id], property.id, id));
        },
        make: rows
          ? name => {
              const id = shown.makes(property, row.id, name);
              return id ? { id, label: name } : undefined;
            }
          : undefined,
        done: () => {
          shown.host.shell.closePopup();
          cell.focus();
        },
      }),
    box.left,
    box.bottom + 2,
  );
}

/* ---- a cell ---- */

/* One cell, as the type of its property shows it and changes it. What is typed is kept when the field is left or
   Enter is pressed, which goes back to the cell; Escape goes back with the cell as it was. A value the property does
   not take is refused with the reason, and the field shows what the cell holds again. */
export const Cell = ({
  shown,
  property,
  row,
  wraps,
}: {
  shown: TableShown;
  property: Property;
  row: Row;
  /* the view wraps the column: a text goes on in a next line where it is longer than the column is wide */
  wraps?: boolean;
}): VNode | string | readonly (VNode | string)[] => {
  const { locked, named, open } = shown;
  /* an operation that is done, or refused with the reason */
  const act = shown.does;
  const value = valueOf(row, property);
  const on = [row.id];
  const mark = { 'data-c': property.id, 'aria-label': property.name, disabled: locked };
  /* a field that is typed in: what it shows, and what keeps what was typed */
  const typed = (
    shows: string,
    keep: (typed: string) => boolean,
  ): { value: string; onKeyDown: (event: KeyboardEvent) => void; onChange: (event: Event) => void } => ({
    value: shows,
    onKeyDown: (event: KeyboardEvent) => {
      const field = event.currentTarget as HTMLInputElement;
      if (event.key === 'Enter') {
        event.preventDefault();
        cellOf(field)?.focus();
      } else if (event.key === 'Escape') {
        event.stopPropagation();
        field.value = shows;
        cellOf(field)?.focus();
      }
    },
    onChange: (event: Event) => {
      const field = event.currentTarget as HTMLInputElement;
      if (field.value.trim() !== shows && !keep(field.value.trim())) field.value = shows;
    },
  });
  switch (property.type) {
    case 'text': {
      const Field = wraps ? 'textarea' : 'input';
      return (
        <Field
          class={'in cell' + (property.title ? ' ttl' : '') + (wraps ? ' km-wrapped' : '')}
          rows={wraps ? 1 : undefined}
          ref={wraps ? (field: HTMLTextAreaElement | HTMLInputElement | null) => fitHeight(field) : undefined}
          {...mark}
          {...typed(textOf(value), text => act(table => setText(table, on, property.id, text)))}
          onInput={
            property.title && !textOf(value) && !locked
              ? event => {
                  /* @ as the start of the title of a new row picks an item of another document to add it as */
                  const field = event.currentTarget;
                  if (!field.value.startsWith('@')) return;
                  const query = field.value.slice(1);
                  field.value = '';
                  pickExisting(shown, row, field, query);
                }
              : wraps
                ? event => fitHeight(event.currentTarget)
                : undefined
          }
        />
      );
    }
    case 'number':
      return (
        <input
          class="in cell num"
          {...mark}
          inputMode="decimal"
          {...typed(textOf(value), text =>
            act(table => (text ? setNumber(table, on, property.id, Number(text)) : clearCell(table, on, property.id))),
          )}
        />
      );
    case 'date':
      return (
        <input
          class="in cell"
          type="date"
          {...mark}
          {...typed(textOf(value), date => act(table => setDate(table, on, property.id, date)))}
        />
      );
    case 'dateTime': {
      const was = textOf(value);
      const shows = was.replace(OFFSET, '');
      return (
        <input
          class="in cell"
          type="datetime-local"
          step={/:\d{2}:\d{2}/.test(shows) && !shows.endsWith(':00') ? 1 : undefined}
          {...mark}
          {...typed(shows.length === 19 && shows.endsWith(':00') ? shows.slice(0, 16) : shows, moment =>
            act(table => setDateTime(table, on, property.id, momentOf(moment, was))),
          )}
        />
      );
    }
    case 'time':
      return (
        <input
          class="in cell"
          type="time"
          step={textOf(value).length > 5 ? 1 : undefined}
          {...mark}
          {...typed(textOf(value), time => act(table => setTime(table, on, property.id, time)))}
        />
      );
    case 'checkbox':
      /* The click that ticks a box also marks its row, and the row is drawn again before the box says that it
         changed: by then the box shows what the row holds again, so the tick is the other of what the row holds. */
      return (
        <input
          type="checkbox"
          {...mark}
          checked={!!value}
          onChange={() => act(table => setChecked(table, on, property.id, !value))}
        />
      );
    case 'selection': {
      const chosen = textOf(value);
      const options = (property.options ?? []).map(option => option.id);
      /* The option shows as the tag it is; a press on it opens the list of the options, with its search, where the
         browser would open its own. What chooses an option of the field itself, as a key that is typed does, is kept
         too. */
      return (
        <select
          class={'km-pick' + (chosen ? ' c-' + colourOf(property, chosen) : ' none')}
          {...mark}
          value={chosen}
          ref={opens(from => pickOption(shown, property, row, from))}
          onMouseDown={event => {
            event.preventDefault();
            /* a press of the right button opens the menu of the row */
            if (event.button === 0) pickOption(shown, property, row, event.currentTarget);
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
              return;
            event.preventDefault();
            event.stopPropagation();
            pickOption(shown, property, row, event.currentTarget);
          }}
          onChange={event => {
            const to = event.currentTarget.value;
            act(table => setOption(table, on, property.id, to));
          }}
        >
          <option value=""></option>
          {(options.includes(chosen) || !chosen ? options : [...options, chosen]).map(option => (
            <option value={option}>{optionName(property, option)}</option>
          ))}
        </select>
      );
    }
    case 'multipleSelection':
      return (
        <div
          class="km-many"
          role="button"
          data-c={property.id}
          aria-label={property.name}
          aria-disabled={locked}
          ref={locked ? undefined : opens(from => pickOption(shown, property, row, from))}
          onClick={event => locked || pickOption(shown, property, row, event.currentTarget)}
        >
          {listOf(value).map(option => (
            <span class={'pill c-' + colourOf(property, option)}>{optionName(property, option)}</span>
          ))}
        </div>
      );
    case 'relation': {
      const related = shown.related(property);
      const pick = (from: HTMLElement): void => pickRelated(shown, property, row, from);
      return (
        <div
          class="km-many"
          role="button"
          data-c={property.id}
          aria-label={property.name}
          aria-disabled={locked}
          ref={locked ? undefined : opens(pick)}
          onClick={event => locked || pick(event.currentTarget)}
        >
          {related.kind === 'project' ? (
            listOf(value).map(id => <Leads host={shown.host} to={named(id)} open={open} />)
          ) : related.kind === 'items' ? (
            <Elements shown={shown} property={property} keys={listOf(value)} />
          ) : (
            <RelatedRows shown={shown} property={property} related={related} ids={listOf(value)} />
          )}
        </div>
      );
    }
    case 'rollup':
      /* what is fetched shows, and is changed where it is held */
      return (
        <div class="km-many km-rollup" data-c={property.id} aria-label={property.name} aria-readonly="true">
          {(shown.doc ? rolledUp(shown.doc, property, row, shown.reach) : []).map(text => (
            <span class="km-rolled">{text}</span>
          ))}
        </div>
      );
  }
};
