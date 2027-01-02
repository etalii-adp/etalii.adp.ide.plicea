/* What a person does on a Kanban board with the pointer and the keys: a click selects a part, a drag puts it elsewhere,
   a double click opens an item, names a column or a swimlane, and adds an item where there is none, and the arrows walk
   from card to card. */
import {
  type KeyScope,
  addsToSelection,
  canvasKeys,
  pickedOf,
  take,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import type { KanbanDocument } from '../../document';
import { type Sort, columnOf, laneOf, sortOf } from '../../format/board';
import { addItem, moveEntry, moveItems, rename as renamed } from '../../format/operations';
import type { BoardShown, BoardState } from '../use-board';
import { dragOver } from './dragging';
import { boardMenu, partMenu } from './menus';
import { type Target, targetAt } from './targets';

export interface BoardGestures {
  readonly keys: KeyScope;
  readonly typed: (id: string, text: string) => void;
  /* a press on a card, or on the head of a column or a swimlane */
  readonly press: (event: PointerEvent, id: string) => void;
  /* a press, a double click and a right click anywhere on the board */
  readonly ground: (event: PointerEvent) => void;
  readonly twice: (event: MouseEvent) => void;
  readonly menu: (event: MouseEvent) => void;
}
/* what has a press of its own inside a part */
const OWN = 'button, a, input, .ilk, [role="button"]';

/* puts what was dragged where it was let go */
function placed(doc: KanbanDocument, ids: readonly string[], target: Target): void {
  if (target.sort === 'item') {
    moveItems(doc, ids, target.place);
    return;
  }
  for (const id of ids) {
    moveEntry(target.sort === 'column' ? doc.columns : doc.lanes, id, target.before);
  }
}

/** What is done on a board as it is drawn. */
export function gesturesOf(shown: BoardShown, state: BoardState): BoardGestures {
  const { host, locked, change, pick } = shown;
  const { doc, plane, selecting, run, rename, renaming, renamingNow, live, setDrag, giveUp, panel, at } = state;
  const focused = (): void => {
    plane.current?.focus({ preventScroll: true });
  };
  const open = (id: string): void => {
    pick(id);
    panel.show(true);
  };
  /* the board is drawn with it where it was let go until the document has it there */
  const drop = (ids: readonly string[], target: Target): void => {
    if (doc) {
      const draft = structuredClone(doc) as KanbanDocument;
      placed(draft, ids, target);
      live.show(draft);
    }
    void change(d => {
      placed(d, ids, target);
    }, pickedOf(ids)).finally(() => {
      live.show(null);
    });
  };
  const dragged = (id: string, sort: Sort): readonly string[] =>
    sort === 'item' && selecting.on(id)
      ? (doc?.items ?? []).filter(one => selecting.on(one.id)).map(one => one.id)
      : [id];
  const press: BoardGestures['press'] = (event, id) => {
    const sort = doc && sortOf(doc, id);
    if (event.button || renaming === id || !plane.current || !sort || (event.target as Element).closest(OWN)) {
      return;
    }
    take(event);
    event.stopPropagation();
    focused();
    if (addsToSelection(event)) {
      pick(pickedOf(toggled(selecting.ids, id)));
      return;
    }
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const ids = dragged(id, sort);
    const room = plane.current;
    let target: Target | undefined;
    giveUp.current = dragOver(
      event,
      room,
      {
        move: (by, to) => {
          target = targetAt(room, sort, to, ids);
          setDrag({ ids, sort, at: { x: box.left + by.x, y: box.top + by.y }, width: box.width, target });
        },
        up: moved => {
          setDrag(null);
          if (!moved) {
            pick(id);
          } else if (target) {
            drop(ids, target);
          }
        },
        cancel: () => {
          setDrag(null);
        },
      },
      locked,
    );
  };
  const placeUnder = (event: MouseEvent) => {
    const target = targetAt(plane.current, 'item', { x: event.clientX, y: event.clientY });
    return target?.sort === 'item' ? target.place : undefined;
  };
  const ground = (event: PointerEvent): void => {
    if (event.button || (event.target as Element).closest(`[data-el], ${OWN}`)) {
      return;
    }
    focused();
    if (!addsToSelection(event)) {
      pick('');
    }
  };
  /* the pointer is held while it is pressed, so that what is under a double click is looked for by its place */
  const twice = (event: MouseEvent): void => {
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const id = under?.closest<HTMLElement>('[data-el]')?.dataset.el;
    if (under?.closest(OWN)) {
      return;
    }
    if (id) {
      if (doc && sortOf(doc, id) === 'item') {
        open(id);
      } else if (!locked) {
        rename(id);
      }
      return;
    }
    if (under?.closest('[data-column]')) {
      const place = placeUnder(event);
      run(d => addItem(d, {}, place), true);
    }
  };
  const menu = (event: MouseEvent): void => {
    event.preventDefault();
    const id = (event.target as Element).closest<HTMLElement>('[data-el]')?.dataset.el;
    if (id && !selecting.on(id)) {
      pick(id);
    }
    host.shell.menu(
      id ? partMenu(shown, state, id) : boardMenu(state, placeUnder(event)),
      event.clientX,
      event.clientY,
    );
  };
  const typed = (id: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!locked && text.trim()) {
      void change(d => {
        renamed(d, id, text);
      });
    }
  };
  /* the card beside the one that is selected: above or below it, or as high in the next place that has one */
  const walk = (key: string): boolean => {
    const item = doc?.items.find(one => one.id === selecting.ids[0]);
    if (!doc || !item || selecting.ids.length !== 1) {
      return false;
    }
    const [column, lane] = [columnOf(doc, item), laneOf(doc, item)?.id];
    const here = at(column?.id ?? '', lane);
    const place = here.findIndex(one => one.id === item.id);
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      const next = here[place + (key === 'ArrowUp' ? -1 : 1)];
      if (next) {
        pick(next.id);
      }
      return true;
    }
    const by = key === 'ArrowLeft' ? -1 : 1;
    for (let to = doc.columns.findIndex(one => one === column) + by; doc.columns[to]; to += by) {
      const there = at(doc.columns[to]?.id ?? '', lane);
      const next = there[Math.min(Math.max(place, 0), there.length - 1)];
      if (next) {
        pick(next.id);
        break;
      }
    }
    return true;
  };
  const canvas = canvasKeys({
    selecting,
    actions: id => partMenu(shown, state, id),
    renaming,
    locked,
    more: event => {
      if (!/^Arrow(Up|Down|Left|Right)$/.test(event.key) || event.ctrlKey || event.altKey || event.metaKey) {
        return false;
      }
      if (!walk(event.key)) {
        return false;
      }
      event.preventDefault();
      return true;
    },
  });
  /* Escape gives up a drag before it is anything else */
  const keys: KeyScope = {
    ...canvas,
    keys: event => (event.key === 'Escape' && !!giveUp.current?.()) || !!canvas.keys?.(event),
  };
  return { keys, typed, press, ground, twice, menu };
}
