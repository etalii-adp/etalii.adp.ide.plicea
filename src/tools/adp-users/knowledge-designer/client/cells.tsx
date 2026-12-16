/* The cells of a knowledge table, each changed in its place by the editor of its type: a text, a number, a date, a
   date and a time and a time are typed over the cell, where Enter keeps what was typed and Escape leaves the cell as
   it was; a checkbox is ticked in place; a selection, a multiple selection, a relation and a link open a list under
   the cell, with a search that has the focus, and a name that is typed there and is no option makes that option and
   chooses it. And the keys of the sheet, which has the roles of a grid: the arrows move between the cells, Enter starts an
   edit, Tab goes to the next cell. What is typed and not kept yet is in the page alone. */
import { h, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import type { TableProperty, TableRow } from '../document';
import {
  addItem,
  clearCell,
  removeItem,
  setChecked,
  setDate,
  setDateTime,
  setLink,
  setNewOption,
  setNumber,
  setOption,
  setText,
  setTime,
} from './operations';
import { COLOURS, colourOf, typedIn, type TableShown } from './parts.tsx';
import { holdsMany, keyOfRow, listOf, optionName, textOf, titleOf, valueOf } from './query';
import { itemsOf } from './linked';
import { rolledUp } from './rollup';
import { ItemIcon, Leads, type DeepReadonly, type Item } from '../../../../core/client/common/tool/kit';
import { ico } from '../../../ide/ide-symbols/client/public';
import { ProjectPicker } from '../../../ide/ide-links/client/public';

type Property = DeepReadonly<TableProperty>;
type Row = DeepReadonly<TableRow>;

/* ---- the list under a cell ---- */

/* one line of the list: what it chooses, what it is called, and how it is drawn: as the tag of an option in its
   colour, or with the sign of an item */
interface Choice {
  id: string;
  label: string;
  colour?: string;
  icon?: VNode;
}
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

/* what opens the list of a cell, by the element of the cell that opens it: a key on the cell opens it too */
const openers = new WeakMap<Element, () => void>();
const opens =
  (open: (from: HTMLElement) => void) =>
  (from: HTMLElement | null): void => {
    if (from) openers.set(from, () => open(from));
  };
/* the cell an element is in, which has the focus of the grid when nothing in it is edited */
const cellOf = (from: Element | null): HTMLElement | null => from?.closest<HTMLElement>('td') ?? null;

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
/* The list of what a link can name, under its cell: the items of the document it names items of, each by its name
   and, where it has them, the names above it; or, where it names none, the items of the project. A link that holds one
   item is given the one that is chosen; any other ticks the items it holds. */
function pickItem(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
  const cell = cellOf(from) ?? from;
  const box = cell.getBoundingClientRect();
  const many = holdsMany(property);
  shown.host.shell.popup(
    () =>
      h(Picker, {
        lines: property.target
          ? itemsOf(shown.linked, property.target).map(item => ({
              id: item.key,
              label: [...item.path, item.name].join(' › '),
            }))
          : shown.linkable.map(item => ({
              id: item.id,
              label: item.name,
              icon: <ItemIcon host={shown.host} item={item} />,
            })),
        holds: listOf(valueOf(row, property)),
        many,
        asks: 'Search for an item',
        none: many ? undefined : 'Nothing',
        choose: (id, chosen) => {
          shown.act(table =>
            chosen || many
              ? (chosen ? addItem : removeItem)(table, [row.id], property.id, id)
              : setLink(table, [row.id], property.id, ''),
          );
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

/* What a link that names items of a document holds: each item by its name, which opens that document; one that is
   not in it shows as its key with the mark that it is not found, and nothing is marked while the document is not
   read yet. */
const Elements = ({ shown, property, keys }: { shown: TableShown; property: Property; keys: readonly string[] }) => {
  const document = shown.linked.find(one => one.itemId === property.target);
  const item = property.target ? shown.named(property.target) : undefined;
  return (
    <>
      {keys.map(key => {
        const found = document?.items.find(one => one.key === key);
        if (found && item)
          return (
            <button
              class="lnk km-rel"
              data-linked={key}
              title={`Open ${item.name}`}
              onClick={event => {
                event.stopPropagation();
                shown.open(item);
              }}
            >
              {found.name}
            </button>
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
const LINK_LOST = 'The document of this item is not found';

/* The list of the rows a relation can name, under its cell: those of the table it names rows of, each by its title.
   A relation that holds one row is given the one that is chosen; any other ticks the rows it holds. A title that is
   typed there and is no row makes that row in the table the relation names rows of, and relates it here. */
function pickRow(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
  const cell = cellOf(from) ?? from;
  const box = cell.getBoundingClientRect();
  const { doc } = shown.related(property);
  const many = holdsMany(property);
  shown.host.shell.popup(
    () =>
      h(Picker, {
        lines: (doc?.rows ?? []).map(other => ({ id: other.id, label: doc ? titleOf(doc, other) : other.id })),
        holds: listOf(valueOf(row, property)),
        many,
        asks: 'Search for a row, or type a new one',
        none: many ? undefined : 'Nothing',
        choose: (id, chosen) => {
          shown.act(table => (chosen ? addItem : removeItem)(table, [row.id], property.id, id));
        },
        make: name => {
          const id = shown.makes(property, row.id, name);
          return id ? { id, label: name } : undefined;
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

/* ---- a date and a time ---- */

const OFFSET = /(Z|[+-]\d{2}:\d{2})$/;
const two = (number: number): string => String(number).padStart(2, '0');
/* how far the clock of this computer is from UTC now, as ISO 8601 writes it */
function offsetHere(): string {
  const minutes = -new Date().getTimezoneOffset();
  const [hours, rest] = [Math.floor(Math.abs(minutes) / 60), Math.abs(minutes) % 60];
  return `${minutes < 0 ? '-' : '+'}${two(hours)}:${two(rest)}`;
}
/* A date and a time is kept "with its offset, as entered": the field shows the day and the time as they are written,
   and what is typed gets the offset the value had, or the one of this computer where it had none. */
const momentOf = (typed: string, was: string): string =>
  typed && `${typed}${typed.length === 16 ? ':00' : ''}${OFFSET.exec(was)?.[0] ?? offsetHere()}`;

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
  const { locked, named, open, pick } = shown;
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
      const { item, doc } = shown.related(property);
      /* Each row it names leads to that row: in this table it is marked, and in another table that table opens
         with it marked. A press beside them opens the list of the rows it can name. A row that is not there, or
         whose table is not, shows as what the cell names with the mark that it is not found; nothing is marked while
         the other table is on its way. */
      const lost = item ? `Not found in ${item.name}` : 'The table of this row is not found';
      return (
        <div
          class="km-many"
          role="button"
          data-c={property.id}
          aria-label={property.name}
          aria-disabled={locked}
          ref={locked ? undefined : opens(from => pickRow(shown, property, row, from))}
          onClick={event => locked || pickRow(shown, property, row, event.currentTarget)}
        >
          {listOf(value).map(id => {
            const other = doc?.rows.find(one => one.id === id);
            if (other && doc && item)
              return (
                <button
                  class="lnk km-rel"
                  data-rel={id}
                  title={item === shown.item ? undefined : `Open ${item.name}`}
                  onClick={event => {
                    event.stopPropagation();
                    if (item === shown.item) pick(`r.${id}`);
                    else open(item, `r.${id}`);
                  }}
                >
                  {titleOf(doc, other)}
                </button>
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
        </div>
      );
    }
    case 'link':
      /* the item shows as what leads to it; a press beside it opens the list of the items */
      return (
        <div
          class="km-many"
          role="button"
          data-c={property.id}
          aria-label={property.name}
          aria-disabled={locked}
          ref={locked ? undefined : opens(from => pickItem(shown, property, row, from))}
          onClick={event => locked || pickItem(shown, property, row, event.currentTarget)}
        >
          {property.target ? (
            <Elements shown={shown} property={property} keys={listOf(value)} />
          ) : (
            listOf(value).map(id => <Leads host={shown.host} to={named(id)} open={open} />)
          )}
        </div>
      );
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

/* ---- the keys of the sheet ---- */

/* the cell of a row of the sheet an element is in, with its row: nothing in a heading, in the line for a new row and
   in the line of the calculations */
function placeOf(from: Element | null): { cell: HTMLElement; line: HTMLElement } | undefined {
  const cell = from?.closest<HTMLElement>('td[data-col]');
  const line = cell?.parentElement;
  return cell && line?.dataset.el?.startsWith('r.') ? { cell, line } : undefined;
}
/* the row of the sheet before or after one, past the headings and the lines between the rows */
function rowBeside(line: Element, step: 1 | -1): HTMLElement | undefined {
  let other = step > 0 ? line.nextElementSibling : line.previousElementSibling;
  while (other && !(other instanceof HTMLElement && other.dataset.el?.startsWith('r.')))
    other = step > 0 ? other.nextElementSibling : other.previousElementSibling;
  return other instanceof HTMLElement ? other : undefined;
}
const cellsOf = (line: Element): HTMLElement[] => [...line.querySelectorAll<HTMLElement>(':scope > td[data-col]')];
/* The cell beside one: in its row, and where the row ends in the row after it, or before it. */
function cellBeside(cell: HTMLElement, line: HTMLElement, step: 1 | -1): HTMLElement | undefined {
  const cells = cellsOf(line);
  const beside = cells[cells.indexOf(cell) + step];
  if (beside) return beside;
  const other = rowBeside(line, step);
  return other && cellsOf(other).at(step > 0 ? 0 : -1);
}
/* A text that wraps is as high as its lines, where the browser does not size a field to what it holds itself */
function fitHeight(field: HTMLTextAreaElement | HTMLInputElement | null): void {
  if (!(field instanceof HTMLTextAreaElement)) return;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}
/* An edit of a cell is started: its field is typed in with what it holds selected, its box is ticked, its list
   opens. */
export function start(cell: HTMLElement): void {
  const field = cell.querySelector<HTMLElement>('input:not(.km-tick), textarea, select, .km-many');
  if (!field || field.matches(':disabled, [aria-disabled="true"]')) return;
  const open = openers.get(field);
  if (open) open();
  else if (field instanceof HTMLInputElement && field.type === 'checkbox') field.click();
  else {
    field.focus();
    if ((field instanceof HTMLInputElement && field.type !== 'date') || field instanceof HTMLTextAreaElement)
      field.select();
  }
}
/* The keys of the sheet. On a cell: the arrows move to the cell beside, above and under it, Enter starts an edit,
   Shift+Enter adds a row under the row of the cell, and Delete deletes the rows that are selected. In a field of a
   cell the keys are the field's, which goes back to its cell on Enter and Escape. Tab goes to the next cell, and
   Shift+Tab to the one before, from a cell and from a field, which keeps what was typed. */
export function sheetKeys(
  event: KeyboardEvent,
  does: { addUnder: (row: string, column: string, group?: string) => void; deleteSelected: () => boolean },
): void {
  const place = placeOf(event.target as Element);
  if (!place) return;
  const { cell, line } = place;
  const to = (other: HTMLElement | null | undefined): void => {
    if (!other) return;
    event.preventDefault();
    other.focus();
  };
  if (event.key === 'Tab') return to(cellBeside(cell, line, event.shiftKey ? -1 : 1));
  if (event.target !== cell) return;
  const under = (step: 1 | -1): HTMLElement | null | undefined =>
    rowBeside(line, step)?.querySelector<HTMLElement>(`:scope > td[data-col="${CSS.escape(cell.dataset.col ?? '')}"]`);
  switch (event.key) {
    case 'ArrowLeft':
      return to(cellsOf(line)[cellsOf(line).indexOf(cell) - 1]);
    case 'ArrowRight':
      return to(cellsOf(line)[cellsOf(line).indexOf(cell) + 1]);
    case 'ArrowUp':
      return to(under(-1));
    case 'ArrowDown':
      return to(under(1));
    case 'Enter':
      event.preventDefault();
      if (event.shiftKey) does.addUnder(line.dataset.el?.slice(2) ?? '', cell.dataset.col ?? '', line.dataset.in);
      else start(cell);
      return;
    case 'Delete':
      if (does.deleteSelected()) event.preventDefault();
      return;
  }
}
/* the items of the project a link of a table can name: every one that is in a level, but the table itself */
export const linkableFrom = (items: readonly Item[], table: Item): Item[] =>
  items.filter(other => other !== table && !!other.parent);
