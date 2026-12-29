/* The pickers of a cell, each raised at the cell it is for: the options of a property, and the items of the project. */
import { type TableShown, colourOf, COLOURS } from '../../parts';
import { type Property, type Row, cellOf } from '../cells';
import { h } from 'preact';
import { Picker } from './picker.tsx';
import { addItem, removeItem, setOption, setNewOption } from '../../../format/operations/rows';
import { nth } from '../../../../../../../core/platform/present';
import { ProjectPicker } from '../../../../../../ide/ide-links/0.0.1/client/public';
import { listOf, valueOf, keyOfRow } from '../../../format/query/values';

/* The list of the options of a selection or a multiple selection, under its cell. */
export function pickOption(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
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
          const colour = nth(COLOURS, options.length % COLOURS.length);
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
export function pickExisting(shown: TableShown, row: Row, from: HTMLElement, query: string): void {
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
