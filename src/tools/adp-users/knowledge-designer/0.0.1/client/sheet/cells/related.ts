/* The picker of a relation: the rows of the table it is to, or the items it may lead to, raised at the cell. */
import type { TableShown } from '../../parts';
import { type Property, type Choice, ITSELF, type Row, cellOf } from '../cells';
import { h } from 'preact';
import { ItemIcon } from '../../../../../../../core/client/portal/tool/kit';
import { itemsOf } from '../../linked';
import { Picker } from './picker.tsx';
import { addItem, removeItem } from '../../../format/operations/rows';
import { shownAs, holdsMany, listOf, valueOf } from '../../../format/query/values';

/* What a relation offers in its list: the rows of the table it names rows of, each as the relation shows it
   (TableProperty.shows); the items of the document it names items of, each by its name and the names above it, by
   its id; or the items of the project. */
function relatedLines(shown: TableShown, property: Property): Choice[] {
  const related = shown.related(property);
  if (related.kind === 'project') {
    return shown.linkable.map(item => ({
      id: item.id,
      label: item.name,
      icon: h(ItemIcon, { host: shown.host, item }),
    }));
  }
  if (related.kind === 'items') {
    return itemsOf(shown.linked, property.target)
      .filter(item => item.key !== ITSELF)
      .map(item => ({ id: item.id ?? item.key, label: [...item.path, item.name].join(' › ') }));
  }
  const doc = related.doc;
  return (doc?.rows ?? []).map(other => ({
    id: other.id,
    label: doc ? (shown.names.row(property, other.id) ?? shownAs(doc, property.shows, other)) : other.id,
  }));
}

/* The list of what a relation can name, under its cell, searched by what each shows as. A relation that holds one is
   given the one that is chosen; any other ticks what it holds. A name that is typed where it names rows of a table
   makes a row there. */
export function pickRelated(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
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
