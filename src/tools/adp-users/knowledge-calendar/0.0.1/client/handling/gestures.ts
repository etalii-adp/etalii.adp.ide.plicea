/* What a person does on a calendar with the pointer and the keys: a click selects an entry, a drag puts it at another
   time, a drag by its end makes it longer, a drag over empty time draws a new one, and a double click names an entry or
   adds one where there is none. */
import {
  type KeyScope,
  type MenuEntry,
  addsToSelection,
  canvasKeys,
  follow,
  pickedOf,
  still,
  take,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { DAY } from '../../disk/days';
import { type Occurrence, type Span, ruleOf } from '../../format/occurrences';
import { addEntry, detach, entryOf, putAll, putEntry } from '../../format/operations';
import type { CalendarShown, CalendarState } from '../use-calendar';
import { drawnBetween, endedAt, movedTo, sameSpan, spanIn } from './dragging';
import { entryMenu } from './menus';
import { type Place, placeAt } from './places';
import { stepped } from '../looking';

export interface CalendarGestures {
  readonly keys: KeyScope;
  readonly typed: (id: string, text: string) => void;
  /* a press on an entry, by its middle or by its end */
  readonly press: (event: PointerEvent, one: Occurrence, end?: boolean) => void;
  /* a press, a double click and a right click anywhere on the days */
  readonly ground: (event: PointerEvent) => void;
  readonly twice: (event: MouseEvent) => void;
  readonly menu: (event: MouseEvent) => void;
}

const NOT_GROUND = '[data-el], button, a, input, .cal-found';

/** What is done on a calendar as it is drawn. */
export function gesturesOf(shown: CalendarShown, state: CalendarState): CalendarGestures {
  const { host, locked, change, pick } = shown;
  const { doc, room, selecting, run, rename, renaming, renamingNow, draw, everything, look, show } = state;
  const placed = (event: MouseEvent): Place | undefined =>
    placeAt({ x: event.clientX, y: event.clientY }, room.current);
  const focused = (event: Event): void => {
    if (!(event.target as Element).closest('input')) {
      room.current?.focus({ preventScroll: true });
    }
  };
  /* an entry stays drawn where it was let go until the calendar has it there */
  const put = (operation: Parameters<typeof run>[0]): void => {
    let next = '';
    void change(
      d => void (next = operation(d)),
      () => next,
    ).finally(() => {
      draw(null);
    });
  };
  const dropped = (event: PointerEvent, one: Occurrence, to: Span): void => {
    const { id } = one.entry;
    if (!ruleOf(one.entry)) {
      put(d => putEntry(d, id, to));
      return;
    }
    draw(null);
    const entry = (label: string, icon: string, operation: Parameters<typeof run>[0]): MenuEntry => ({
      label,
      icon,
      action: () => {
        run(operation);
      },
    });
    host.shell.menu(
      [
        entry('Change This One', 'calendar', d => detach(d, id, one.day, to)),
        entry('Change Every One', 'cycle', d => putAll(d, id, spanIn(one), to)),
      ],
      event.clientX,
      event.clientY,
    );
  };
  const press: CalendarGestures['press'] = (event, one, end = false) => {
    const { id } = one.entry;
    if (event.button || renaming === id || !room.current) {
      return;
    }
    take(event);
    event.stopPropagation();
    focused(event);
    if (addsToSelection(event)) {
      pick(pickedOf(toggled(selecting.ids, id)));
      return;
    }
    const from = placed(event);
    let to: Span | null = null;
    follow(event, room.current, {
      move: (dx, dy, now) => {
        const at = placed(now);
        if (locked || !from || (to === null && still(dx, dy)) || !at) {
          return;
        }
        to = (end ? endedAt : movedTo)(spanIn(one), from, at);
        draw({ id, day: one.day, to });
      },
      up: now => {
        if (!to || sameSpan(to, one)) {
          draw(null);
          pick(id);
        } else {
          dropped(now, one, to);
        }
      },
      cancel: () => {
        draw(null);
      },
    });
  };
  const ground = (event: PointerEvent): void => {
    if (event.button || !room.current || (event.target as Element).closest(NOT_GROUND)) {
      return;
    }
    focused(event);
    const from = placed(event);
    let to: Span | null = null;
    follow(event, room.current, {
      move: (dx, dy, now) => {
        const at = placed(now);
        if (locked || !from || !at || (to === null && still(dx, dy))) {
          return;
        }
        to = drawnBetween(from, at);
        draw({ to });
      },
      up: () => {
        const span = to;
        draw(null);
        if (span) {
          run(d => addEntry(d, span), true);
        } else if (!addsToSelection(event)) {
          pick('');
        }
      },
      cancel: () => {
        draw(null);
      },
    });
  };
  /* the pointer is held while it is pressed, so that what is under a double click is looked for by its place */
  const twice = (event: MouseEvent): void => {
    const under = document.elementFromPoint(event.clientX, event.clientY);
    const id = under?.closest<HTMLElement>('[data-el]')?.dataset.el;
    if (locked || under?.closest('input, button, a, .cal-found, .ilk')) {
      return;
    }
    if (id) {
      rename(id);
      return;
    }
    const at = placed(event);
    if (at) {
      const start = at.day * DAY + (at.minute === undefined ? 0 : Math.floor(at.minute / 30) * 30);
      const entire = at.minute === undefined;
      run(d => addEntry(d, { start, end: start + (entire ? DAY : 60), entire }), true);
    }
  };
  const menu = (event: MouseEvent): void => {
    event.preventDefault();
    const on = (event.target as Element).closest<HTMLElement>('[data-el]');
    const id = on?.dataset.el;
    if (id && !selecting.on(id)) {
      pick(id);
    }
    const day = on?.dataset.of;
    const at = placed(event);
    host.shell.menu(
      id
        ? entryMenu(shown, state, id, day === undefined ? undefined : Number(day))
        : everything(
            at && { day: at.day, minute: at.minute === undefined ? undefined : Math.floor(at.minute / 30) * 30 },
          ),
      event.clientX,
      event.clientY,
    );
  };
  const typed = (id: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const was = doc?.entries.find(entry => entry.id === id)?.title;
    const title = text.trim();
    if (locked || was === undefined || !title || title === was) {
      return;
    }
    void change(d => {
      const entry = entryOf(d, id);
      if (entry) {
        entry.title = title;
      }
    });
  };
  const keys = canvasKeys({
    selecting,
    actions: id => entryMenu(shown, state, id),
    renaming,
    locked,
    more: event => {
      const by = { PageUp: -1, PageDown: 1 }[event.key];
      if (!by || event.ctrlKey || event.altKey || event.metaKey) {
        return false;
      }
      event.preventDefault();
      show(stepped(look, by));
      return true;
    },
  });
  return { keys, typed, press, ground, twice, menu };
}
