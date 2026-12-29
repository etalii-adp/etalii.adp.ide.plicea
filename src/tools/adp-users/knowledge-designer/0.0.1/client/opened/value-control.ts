/* The field a value of each type is typed in. */
import {
  type Choice,
  type DeepReadonly,
  type Item,
  type PropControl,
  type ToolHost,
  choice,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import { type Doc, relatedTo, rowShown } from './relations';
import type { TableProperty } from '../../document';
import { itemsOf, lastLinked } from '../linked';
import { present } from '../../../../../../core/platform/present';
import { type TableValue, holdsMany, listOf, optionName, textOf } from '../../format/query/values';

/* the control that changes the value a row has for a property, in the Properties */
export function valueControl(
  host: ToolHost,
  item: Item,
  doc: Doc,
  property: DeepReadonly<TableProperty>,
  value: DeepReadonly<TableValue> | undefined,
  set: (value: TableValue) => void,
  locked: boolean,
): string | PropControl {
  switch (property.type) {
    case 'checkbox':
      return {
        field: value ? 'true' : '',
        tick: true,
        lock: locked,
        set: on => {
          set(!!on);
        },
      };
    case 'selection':
      return choice(
        textOf(value),
        ['', ...new Set([...(property.options ?? []).map(option => option.id), ...listOf(value)])].map(
          (option): Choice => [option, option ? optionName(property, option) : 'None'],
        ),
        set,
        locked,
      );
    case 'multipleSelection': {
      const has = listOf(value);
      return {
        many: has.map((option): Choice => [option, optionName(property, option)]),
        options: (property.options ?? [])
          .filter(option => !has.includes(option.id))
          .map((option): Choice => [option.id, option.name]),
        add: option => {
          set([...has, option]);
        },
        remove: option => {
          set(has.filter(other => other !== option));
        },
        lock: locked,
      };
    }
    case 'relation': {
      /* the rows of the table it names rows of, as it shows them; the items of the document it names items of; or the
         items of the project */
      const related = relatedTo(host, item, doc, property);
      const table = related.doc;
      const offered: Choice[] =
        related.kind === 'project'
          ? host.hierarchy
              .everyItem()
              .filter(other => other !== item && !!other.parent)
              .map((other): Choice => [other.id, other.name])
          : related.kind === 'items'
            ? itemsOf(lastLinked(), property.target)
                .filter(one => one.key !== '@')
                .map((one): Choice => [one.id ?? one.key, one.name])
            : (table?.rows ?? []).map((row): Choice => [
                row.id,
                related.item ? rowShown(host, related.item, present(table, 'table'), property.shows, row) : row.id,
              ]);
      const has = listOf(value);
      if (!holdsMany(property)) {
        return choice(has[0] ?? '', [['', 'Nothing'], ...offered], set, locked);
      }
      const named = (id: string): Choice => offered.find(([one]) => one === id) ?? [id, id];
      return {
        many: has.map(named),
        options: offered.filter(([id]) => !has.includes(id)),
        add: id => {
          set([...has, id]);
        },
        remove: id => {
          set(has.filter(one => one !== id));
        },
        lock: locked,
      };
    }
    case 'number':
      return typed(
        textOf(value),
        text => {
          if (!text) {
            set('');
          } else if (Number.isFinite(Number(text))) {
            set(Number(text));
          }
        },
        locked,
      );
    case 'date':
      return typed(
        textOf(value),
        text => {
          if (!text || /^\d{4}-\d{2}-\d{2}$/.test(text)) {
            set(text);
          }
        },
        locked,
      );
    default:
      return typed(textOf(value), set, locked, property.type === 'text' && !property.title);
  }
}
