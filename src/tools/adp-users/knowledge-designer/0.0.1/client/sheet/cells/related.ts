/* The picker of a relation: the rows of the table it is to, or the items it may lead to, raised at the cell. */
import type { TableShown } from '../../parts';
import { type Property, type Choice, ITSELF, type Row, cellOf } from '../cells';
import { type ComponentChild, h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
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

/* the list that is open under a cell, told of the table as it is drawn again */
let openList: ((shown: TableShown) => void) | null = null;
/** Draws the list of a relation that is open anew with the table: what it offers may have come since it was opened, as
    the rows of another table that was still on its way. */
export const followTable = (shown: TableShown): void => openList?.(shown);

/* The picker of a relation of a table, with what it can name as the table has it now. */
const RelatedPicker = (props: {
  shown: TableShown;
  property: Property;
  row: Row;
  done: () => void;
}): ComponentChild => {
  const { property, row, done } = props;
  const [shown, follow] = useState(props.shown);
  useEffect(() => {
    const own = (now: TableShown): void => {
      if (now.item.id === shown.item.id) {
        follow(now);
      }
    };
    openList = own;
    return () => {
      if (openList === own) {
        openList = null;
      }
    };
  }, []);
  const rows = shown.related(property).kind === 'rows';
  const many = holdsMany(property);
  return h(Picker, {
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
    done,
  });
};

/* The list of what a relation can name, under its cell, searched by what each shows as. A relation that holds one is
   given the one that is chosen; any other ticks what it holds. A name that is typed where it names rows of a table
   makes a row there. */
export function pickRelated(shown: TableShown, property: Property, row: Row, from: HTMLElement): void {
  const cell = cellOf(from) ?? from;
  const box = cell.getBoundingClientRect();
  shown.host.shell.popup(
    () =>
      h(RelatedPicker, {
        shown,
        property,
        row,
        done: () => {
          shown.host.shell.closePopup();
          cell.focus();
        },
      }),
    box.left,
    box.bottom + 2,
  );
}
