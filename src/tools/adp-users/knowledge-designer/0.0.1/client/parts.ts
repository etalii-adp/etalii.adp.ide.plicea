/* What the template parts.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */
import {
  type DeepReadonly,
  type MenuEntry,
  type Presence,
  type Doing,
  type Item,
  type Shown,
  follow,
  still,
  type ToolHost,
} from '../../../../../core/client/portal/tool/kit';
import type { KnowledgeTableDocument, TableProperty, TableView, TablePropertyKind } from '../document';
import type { Linked } from './linked';
import type { Reach } from './rollup';
import type { Outcome } from './operations/views-and-filters';
import { nth } from '../../../../../core/platform/present';
import type { Named } from './query/values';

type Doc = DeepReadonly<KnowledgeTableDocument>;

type Property = DeepReadonly<TableProperty>;

export type View = DeepReadonly<TableView>;

/* what each type of property is called, and its sign */
export const TYPES: Record<TablePropertyKind, { label: string; icon: string }> = {
  text: { label: 'Text', icon: 'text' },
  number: { label: 'Number', icon: 'hash' },
  selection: { label: 'Selection', icon: 'bookmark' },
  multipleSelection: { label: 'Multiple selection', icon: 'checklist' },
  checkbox: { label: 'Checkbox', icon: 'checkbox' },
  date: { label: 'Date', icon: 'calendar' },
  dateTime: { label: 'Date and time', icon: 'calendar' },
  time: { label: 'Time', icon: 'clock' },
  relation: { label: 'Relation', icon: 'join' },
  rollup: { label: 'Rollup', icon: 'fetch' },
};

/* the property that names the rows is a text, and is called and signed as what it is */
const TITLE = { label: 'Title', icon: 'tagi' };

export const signOf = (property: Property): { label: string; icon: string } =>
  property.title ? TITLE : TYPES[property.type];

/* the types a property is added as and changed to */
export const OFFERED: readonly TablePropertyKind[] = [
  'text',
  'number',
  'selection',
  'multipleSelection',
  'checkbox',
  'date',
  'relation',
  'rollup',
];

/* the colours the options of a selection get by turns when they are made */
export const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];

/* the colour of an option as the table draws it: the colour it names, where the table has that colour, and the plain
   one where it names none */
export const colourOf = (property: Property, id: string): string => {
  const option = property.options?.find(one => one.id === id);
  if (!option) {
    return nth(COLOURS, id.length % COLOURS.length);
  }
  return option.colour && COLOURS.includes(option.colour) ? option.colour : 'muted';
};

/* what a knowledge table asks of a collaboration, for the table it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menu, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* What the table is drawn with, beside what every tool is: which of its views shows, the table a relation names rows
   of, with the item that holds it (the document is undefined while it is on its way), the other knowledge tables of
   the project, which a relation can name rows of, what the table names outside itself is called, the items a link
   can name, what adds a row or a view, what shows another view, and what does an
   operation of the table: one that is refused says why and changes nothing, one that leaves the table as it is
   writes nothing, and any other is one change, after which the element pick answers is marked. does answers whether
   the operation was done, which is not when it was refused. makes makes a row with a title in the table a relation
   names rows of and relates it in a cell of a row here, as one step over both tables, and answers the id of the row
   it made. remove deletes rows, and asks first where rows of other tables relate to them. together is what a
   collaboration on the table asks, where the page offers one. */
/* What a relation names: the rows of a table (this one or another, with the item that holds it, and its document
   once it is read), the items of another document (with the item that holds it), or the items of the project. */
export interface Related {
  kind: 'rows' | 'items' | 'project';
  item: Item | undefined;
  doc: Doc | null | undefined;
}

export interface TableShown extends Shown<KnowledgeTableDocument> {
  view: number;
  names: Named;
  related: (property: Property) => Related;
  tables: readonly Item[];
  linkable: readonly Item[];
  /* the documents whose items a link can name, with their items, once they are read (linked.ts) */
  linked: Linked;
  /* what a rollup reaches beyond the table (rollup.ts) */
  reach: Reach;
  add: (entry: 'row' | 'view') => void;
  show: (view: string) => void;
  act: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => void;
  does: (by: (table: KnowledgeTableDocument) => Outcome, pick?: (after: Doc) => string) => boolean;
  makes: (property: Property, row: string, title: string) => string | undefined;
  remove: (rows: readonly string[], then?: () => void) => void;
  together?: Together;
}

/* True right after something was dragged to another place: the click that ends the drag is no press. */
let dragged = false;

export const wasDragged = (): boolean => dragged;

/* how long a line that is let go takes to come to its place, and the others to make room, in milliseconds */
const SETTLES = 150;

const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* A press on one of several things that stand beside each other (across) or under each other, which becomes a drag
   once the pointer moves: mine is the one that is pressed, and the others are what stands with it and has a key (a row
   among the rows of its own group). While it is dragged, the one it would come after is known, or none where it would
   be first, and letting go tells done the key of that one, or nothing for the first place.

   What is dragged is seen to move: it is lifted out of its place and follows the pointer, and the others move aside,
   as they will stand once it is let go, so that the gap it will land in shows; let go, it slides into that gap before
   the order changes. A header of a column, whose cells under it stay where they are, is not lifted: the place it would
   land is marked instead. */
export function dragAmong(
  event: PointerEvent,
  mine: HTMLElement | null,
  across: boolean,
  done: (after: string | undefined) => void,
): void {
  const all = [...(mine?.parentElement?.children ?? [])].filter(
    (one): one is HTMLElement =>
      one instanceof HTMLElement &&
      one.dataset.key !== undefined &&
      one.dataset.in === mine?.dataset.in &&
      one.getAttribute('aria-level') === mine?.getAttribute('aria-level'),
  );
  if (event.button !== 0 || !mine || all.length < 2) {
    return;
  }
  const lifts = mine.tagName !== 'TH';
  const at = all.indexOf(mine);
  let after: string | undefined;
  let moving = false;
  /* where each stood when the drag began, along the way they stand, and how far the others move aside */
  let boxes: Array<{ start: number; end: number }> = [];
  let room = 0;
  let from = 0;
  const startOf = (box: DOMRect): number => (across ? box.left : box.top);
  const endOf = (box: DOMRect): number => (across ? box.right : box.bottom);
  const move = (one: HTMLElement, by: number): void => {
    one.style.transform = by ? (across ? `translateX(${by}px)` : `translateY(${by}px)`) : '';
  };
  const clear = (): void => {
    all.forEach(one => {
      one.classList.remove('to', 'tof', 'drag', 'km-lifted', 'km-aside');
      one.style.transform = '';
    });
  };
  /* the place of the one it comes after, among all, or -1 for the first place */
  const placeOfAfter = (): number => (after === undefined ? -1 : all.findIndex(one => one.dataset.key === after));
  /* how far mine is from the gap it lands in */
  const landing = (): number => {
    const place = placeOfAfter();
    if (place >= at) {
      return nth(boxes, place).end - nth(boxes, at).end;
    }
    const next = place + 1;
    return next === at ? 0 : nth(boxes, next).start - nth(boxes, at).start;
  };
  follow(event, event.currentTarget as HTMLElement, {
    move(dx, dy, pointer) {
      if (!moving && still(dx, dy)) {
        return;
      }
      if (!moving) {
        moving = true;
        boxes = all.map(one => {
          const box = one.getBoundingClientRect();
          return { start: startOf(box), end: endOf(box) };
        });
        const next = boxes[at + 1] ?? nth(boxes, at - 1);
        const gap = at + 1 < all.length ? next.start - nth(boxes, at).end : nth(boxes, at).start - next.end;
        room = nth(boxes, at).end - nth(boxes, at).start + Math.max(0, gap);
        from = across ? pointer.clientX - dx : pointer.clientY - dy;
        if (lifts) {
          mine.classList.add('km-lifted');
          all.forEach(one => {
            if (one !== mine) {
              one.classList.add('km-aside');
            }
          });
        }
      }
      const point = across ? pointer.clientX : pointer.clientY;
      const others = all.filter(one => one !== mine);
      const last = others
        .filter(one => {
          const box = nth(boxes, all.indexOf(one));
          return (box.start + box.end) / 2 < point;
        })
        .pop();
      after = last?.dataset.key;
      if (!lifts) {
        all.forEach(one => {
          one.classList.remove('to', 'tof', 'drag');
        });
        mine.classList.add('drag');
        (last ?? nth(others, 0)).classList.add(last ? 'to' : 'tof');
        return;
      }
      /* mine follows the pointer, kept between the first and the last; the others between its place and the one it
         lands in move aside by its size */
      const lowest = nth(boxes, 0).start - nth(boxes, at).start;
      const highest = nth(boxes, all.length - 1).end - nth(boxes, at).end;
      move(mine, Math.min(highest, Math.max(lowest, point - from)));
      const place = placeOfAfter();
      all.forEach((one, index) => {
        if (one === mine) {
          return;
        }
        move(one, index > at && index <= place ? -room : index < at && index > place ? room : 0);
      });
    },
    up() {
      if (!moving) {
        clear();
        return;
      }
      dragged = true;
      setTimeout(() => (dragged = false));
      const chosen = after;
      if (!lifts || calm()) {
        clear();
        done(chosen);
        return;
      }
      /* it slides into its gap, and then the order changes */
      mine.classList.remove('km-lifted');
      mine.classList.add('km-landing');
      move(mine, landing());
      setTimeout(() => {
        mine.classList.remove('km-landing');
        clear();
        done(chosen);
      }, SETTLES);
    },
    cancel: clear,
  });
}

/* the menu of a button, under it */
export const menuUnder = (host: ToolHost, button: HTMLElement, items: MenuEntry[]): void => {
  const box = button.getBoundingClientRect();
  host.shell.menu(items, box.left, box.bottom + 3);
};

/* a field that is typed in as soon as it shows: it starts with a text, where one is given, all of it selected */
export const typedIn =
  (starts?: string) =>
  (field: HTMLInputElement | null): void => {
    if (!field || field.dataset.on) {
      return;
    }
    field.dataset.on = '1';
    if (starts !== undefined) {
      field.value = starts;
    }
    field.focus();
    field.select();
  };

/* what is drawn of a table is handed: what the tool is drawn with, the table, and the view that shows */
export interface Of {
  shown: TableShown;
  doc: Doc;
  view: View;
}
