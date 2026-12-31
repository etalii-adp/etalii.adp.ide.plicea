/* The cells of a knowledge table, each changed in its place by the editor of its type: a text, a number, a date, a
   date and a time and a time are typed over the cell, where Enter keeps what was typed and Escape leaves the cell as
   it was; a checkbox is ticked in place; a selection, a multiple selection, a relation and a link open a list under
   the cell, with a search that has the focus, and a name that is typed there and is no option makes that option and
   chooses it. And the keys of the sheet, which has the roles of a grid: the arrows move between the cells, Enter starts an
   edit, Tab goes to the next cell. What is typed and not kept yet is in the page alone. */
import { type TableShown, addressOf, colourOf } from '../parts';
import {
  LINK_LOST,
  OFFSET,
  type Property,
  type Row,
  fitHeight,
  momentOf,
  opens,
  toCell,
  useCell,
  useElements,
} from './cells';
import { itemNamed } from '../linked';
import { LinkIcon } from '../../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { Dropdown, Leads } from '../../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import { RelatedRows } from './cells/picker.tsx';
import {
  clearCell,
  setChecked,
  setDate,
  setDateTime,
  setNumber,
  setOption,
  setText,
  setTime,
} from '../../format/operations/rows';
import { rolledUp } from '../rollup';
import { pickExisting, pickOption } from './cells/picker';
import { momentField } from './cells/moments';
import { pickRelated } from './cells/related';
import { listOf, optionName, textOf } from '../../format/query/values';

/* What a link that names items of a document holds: each item by its name, which opens that document; one that is
   not in it shows as its key with the mark that it is not found, and nothing is marked while the document is not
   read yet. */
const Elements = (props: { shown: TableShown; property: Property; keys: readonly string[] }) => {
  const { document, item, shown, property, keys } = useElements(props);

  return (
    <>
      {keys.map(key => {
        const found = itemNamed(shown.linked, property.target, key);
        if (found && item) {
          return (
            <span class="km-rel" data-linked={key}>
              <span>{found.name}</span>
              <LinkIcon
                title={`Open ${item.name}`}
                go={() => {
                  shown.open(item);
                }}
              />
            </span>
          );
        }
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

/* ---- a cell ---- */

/* One cell, as the type of its property shows it and changes it. What is typed is kept when the field is left or
   Enter is pressed, which goes back to the cell; Escape goes back with the cell as it was. A value the property does
   not take is refused with the reason, and the field shows what the cell holds again. */
export const Cell = (props: {
  shown: TableShown;
  property: Property;
  row: Row;
  /* the view wraps the column: a text goes on in a next line where it is longer than the column is wide */
  wraps?: boolean;
}): VNode | string | ReadonlyArray<VNode | string> => {
  const { shown, property, row, wraps, locked, named, open, act, value, on, mark, typed } = useCell(props);

  switch (property.type) {
    case 'text': {
      const Field = wraps ? 'textarea' : 'input';
      const address = addressOf(textOf(value));
      const field = (
        <Field
          class={'in cell' + (property.title ? ' ttl' : '') + (wraps ? ' km-wrapped' : '')}
          {...(wraps ? { rows: 1 } : {})}
          ref={
            wraps
              ? (field: HTMLTextAreaElement | HTMLInputElement | null) => {
                  fitHeight(field);
                }
              : null
          }
          {...mark}
          {...typed(textOf(value), text => act(table => setText(table, on, property.id, text)))}
          onInput={
            property.title && !textOf(value) && !locked
              ? event => {
                  /* @ as the start of the title of a new row picks an item of another document to add it as */
                  const field = event.currentTarget;
                  if (!field.value.startsWith('@')) {
                    return;
                  }
                  const query = field.value.slice(1);
                  field.value = '';
                  pickExisting(shown, row, field, query);
                }
              : wraps
                ? event => {
                    fitHeight(event.currentTarget);
                  }
                : undefined
          }
        />
      );
      /* a text that is the address of a page leads there, beside the field it is typed in */
      return address
        ? [
            field,
            <a
              key="address"
              class="km-address"
              href={address}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={-1}
              title={`Open ${address}`}
              aria-label={`Open ${address}`}
            >
              {ico('external')}
            </a>,
          ]
        : field;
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
          {...momentField(textOf(value), date => act(table => setDate(table, on, property.id, date)))}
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
          {...momentField(shows.length === 19 && shows.endsWith(':00') ? shows.slice(0, 16) : shows, moment =>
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
          {...momentField(textOf(value), time => act(table => setTime(table, on, property.id, time)))}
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
        <Dropdown
          pill
          class={'km-pick' + (chosen ? ' c-' + colourOf(property, chosen) : ' none')}
          {...mark}
          value={chosen}
          at={opens(from => {
            pickOption(shown, property, row, from);
          })}
          onMouseDown={event => {
            event.preventDefault();
            /* a press of the right button opens the menu of the row */
            if (event.button === 0) {
              pickOption(shown, property, row, event.currentTarget);
            }
          }}
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
              return;
            }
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
        </Dropdown>
      );
    }
    case 'multipleSelection':
      return (
        <div
          class="km-many"
          role="button"
          tabIndex={-1}
          onFocus={toCell}
          data-c={property.id}
          aria-label={property.name}
          aria-disabled={locked}
          ref={
            locked
              ? null
              : opens(from => {
                  pickOption(shown, property, row, from);
                })
          }
          onClick={event => {
            if (!locked) {
              pickOption(shown, property, row, event.currentTarget);
            }
          }}
        >
          {listOf(value).map(option => (
            <span class={'pill c-' + colourOf(property, option)}>{optionName(property, option)}</span>
          ))}
        </div>
      );
    case 'relation': {
      const related = shown.related(property);
      const pick = (from: HTMLElement): void => {
        pickRelated(shown, property, row, from);
      };
      return (
        <div
          class="km-many"
          role="button"
          tabIndex={-1}
          onFocus={toCell}
          data-c={property.id}
          aria-label={property.name}
          aria-disabled={locked}
          ref={locked ? null : opens(pick)}
          onClick={event => {
            if (!locked) {
              pick(event.currentTarget);
            }
          }}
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
