/* The parts the designer of a knowledge table is drawn with, whichever part of it draws: what a type of property is
   called and its sign, the colours of the options, what the table is drawn with, and what a press that becomes a
   drag, a menu under a button, a field that is typed in at once and the handle of a line do. */
import type { VNode } from 'preact';
import { follow, still } from '../../../common/drag';
import { ico } from '../../../common/icons.tsx';
import { menu, type MenuEntry } from '../../../common/popups';
import type { DeepReadonly, Item } from '../../../common/ide/types';
import type { Shown } from '../../../common/ide/tools/shared';
import type { KnowledgeTableDocument, TableProperty, TablePropertyType, TableView } from './tools-document';
import type { Outcome } from './tools-operations';
import type { Named } from './tools-query';

type Doc = DeepReadonly<KnowledgeTableDocument>;
type Property = DeepReadonly<TableProperty>;
type View = DeepReadonly<TableView>;

/* what each type of property is called, and its sign */
export const TYPES: Record<TablePropertyType, { label: string; icon: string }> = {
  text: { label: 'Text', icon: 'text' },
  number: { label: 'Number', icon: 'hash' },
  selection: { label: 'Selection', icon: 'bookmark' },
  multipleSelection: { label: 'Multiple selection', icon: 'checklist' },
  checkbox: { label: 'Checkbox', icon: 'checkbox' },
  date: { label: 'Date', icon: 'calendar' },
  dateTime: { label: 'Date and time', icon: 'calendar' },
  time: { label: 'Time', icon: 'clock' },
  relation: { label: 'Relation', icon: 'join' },
  link: { label: 'Link', icon: 'link' },
};
/* the property that names the rows is a text, and is called and signed as what it is */
const TITLE = { label: 'Title', icon: 'tagi' };
export const signOf = (property: Property): { label: string; icon: string } =>
  property.title ? TITLE : TYPES[property.type];
/* the types a property is added as and changed to */
export const OFFERED: readonly TablePropertyType[] = [
  'text',
  'number',
  'selection',
  'multipleSelection',
  'checkbox',
  'date',
  'relation',
  'link',
];
/* the colours the options of a selection get by turns when they are made */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

/* the colour of an option as the table draws it: the colour it names, where the table has that colour, and the plain
   one where it names none */
export const colourOf = (property: Property, id: string): string => {
  const option = property.options?.find(one => one.id === id);
  if (!option) return COLOURS[id.length % COLOURS.length];
  return option.colour && COLOURS.includes(option.colour) ? option.colour : 'muted';
};
/* What the table is drawn with, beside what every tool is: which of its views shows, the table a relation names rows
   of, with the item that holds it (the document is undefined while it is on its way), the other knowledge tables of
   the project, which a relation can name rows of, what the table names outside itself is called, the items a link
   can name, what adds a row or a view, what shows another view, and what does an
   operation of the table: one that is refused says why and changes nothing, one that leaves the table as it is
   writes nothing, and any other is one change, after which the element pick answers is marked. does answers whether
   the operation was done, which is not when it was refused. makes makes a row with a title in the table a relation
   names rows of and relates it in a cell of a row here, as one step over both tables, and answers the id of the row
   it made. remove deletes rows, and asks first where rows of other tables relate to them. */
export interface TableShown extends Shown<KnowledgeTableDocument> {
  view: number;
  names: Named;
  related: (property: Property) => { item: Item | undefined; doc: Doc | null | undefined };
  tables: readonly Item[];
  linkable: readonly Item[];
  add: (entry: 'row' | 'view') => void;
  show: (view: string) => void;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  does: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => boolean;
  makes: (property: Property, row: string, title: string) => string | undefined;
  remove: (rows: readonly string[], then?: () => void) => void;
}

/* True right after something was dragged to another place: the click that ends the drag is no press. */
let dragged = false;
export const wasDragged = (): boolean => dragged;
/* A press on one of several things that stand beside each other (across) or under each other, which becomes a drag
   once the pointer moves: mine is the one that is pressed, and the others are what stands with it and has a key. While
   it is dragged the one it would come after is marked, or the first where it would be first, and letting go tells
   done the key of the one it comes after, or nothing for the first place. */
export function dragAmong(
  event: PointerEvent,
  mine: HTMLElement | null,
  across: boolean,
  done: (after: string | undefined) => void,
): void {
  const all = [...(mine?.parentElement?.children ?? [])].filter(
    (one): one is HTMLElement => one instanceof HTMLElement && one.dataset.key !== undefined,
  );
  if (event.button !== 0 || !mine || all.length < 2) return;
  let after: string | undefined;
  let moving = false;
  const clear = (): void => all.forEach(one => one.classList.remove('to', 'tof', 'drag'));
  follow(event, event.currentTarget as HTMLElement, {
    move(dx, dy, at) {
      if (!moving && still(dx, dy)) return;
      moving = true;
      clear();
      mine.classList.add('drag');
      const point = across ? at.clientX : at.clientY;
      const others = all.filter(one => one !== mine);
      const last = others
        .filter(one => {
          const box = one.getBoundingClientRect();
          return (across ? box.left + box.width / 2 : box.top + box.height / 2) < point;
        })
        .pop();
      after = last?.dataset.key;
      (last ?? others[0]).classList.add(last ? 'to' : 'tof');
    },
    up() {
      clear();
      if (!moving) return;
      dragged = true;
      setTimeout(() => (dragged = false));
      done(after);
    },
    cancel: clear,
  });
}
/* the menu of a button, under it */
export const menuUnder = (button: HTMLElement, items: MenuEntry[]): void => {
  const box = button.getBoundingClientRect();
  menu(items, box.left, box.bottom + 3);
};
/* a field that is typed in as soon as it shows: it starts with a text, where one is given, all of it selected */
export const typedIn =
  (starts?: string) =>
  (field: HTMLInputElement | null): void => {
    if (!field || field.dataset.on) return;
    field.dataset.on = '1';
    if (starts !== undefined) field.value = starts;
    field.focus();
    field.select();
  };

/* what is drawn of a table is handed: what the tool is drawn with, the table, and the view that shows */
export interface Of {
  shown: TableShown;
  doc: Doc;
  view: View;
}
/* The handle of a line that has a place among others: dragged, it takes the line to another place, and pressed, it
   opens the menu that moves the line too. */
export const Handle = ({
  lines,
  done,
}: {
  lines: () => MenuEntry[];
  done: (after: string | undefined) => void;
}): VNode => (
  <button
    class="ib km-grip"
    title="Drag to another place, or press for the menu"
    onPointerDown={event => dragAmong(event, event.currentTarget.parentElement, false, done)}
    onClick={event => dragged || menuUnder(event.currentTarget, lines())}
  >
    {ico('more')}
  </button>
);
