/* The gestures of the plan: moving the canvas, framing, moving what is selected, dragging the ends of a wall or the corners
   of an outline, and drawing what the Toolbox offers. Nothing is written until a gesture ends, and each gesture is one
   step of Undo. */
import {
  addsToSelection,
  besideEverything,
  follow,
  framesOnEmpty,
  joined,
  menuAfterPress,
  movesFromAnywhere,
  pickedOf,
  spaceHeld,
  toggled,
  type PlaneView,
  type Shown,
} from '../../../../../../core/client/portal/tool/kit';
import type { Element } from '../../format/elements';
import type { KindName } from '../../format/schema/kinds';
import type { Vec2 } from '../../format/shapes/vectors';
import { spanOf, type Drawn } from './floor';
import { givenFor, type Showing } from '../operations';
import { LINES, NEAR, reshaped, STILL } from './plan-parts';
import { change, make, type Box, type Working } from '../working';

/** What a press on the plan reads of it, and what it sets. */
export interface PlanHands {
  readonly room: { readonly current: HTMLDivElement | null };
  readonly shown: Shown<Box>;
  readonly working: Working;
  readonly ids: readonly string[];
  readonly elements: readonly Element[];
  readonly drawn: readonly Drawn[];
  /** the entry of the Toolbox that is chosen, and the kind it makes where it makes one */
  readonly way: string;
  readonly kind: KindName | undefined;
  readonly showing: Showing;
  readonly at: PlaneView;
  readonly points: readonly Vec2[];
  /** the one element whose ends or corners can be dragged */
  readonly one: Element | undefined;
  readonly line: readonly Vec2[] | undefined;
  readonly outline: readonly Vec2[] | undefined;
  readonly placeOf: (event: { clientX: number; clientY: number }) => Vec2;
  readonly taken: (p: Vec2, event: { altKey: boolean; shiftKey: boolean }, from?: Vec2, but?: string) => Vec2;
  readonly placed: (to: Vec2) => void;
  readonly finish: (corners: readonly Vec2[]) => void;
  readonly setView: (to: PlaneView) => void;
  readonly setPoints: (to: readonly Vec2[]) => void;
  readonly setPointer: (to: Vec2 | undefined) => void;
  readonly setDragged: (to: Vec2 | undefined) => void;
  readonly setBand: (to: { from: Vec2; to: Vec2 } | undefined) => void;
  readonly setHandled: (to: { index: number; makes: boolean; at: Vec2 } | undefined) => void;
}

/** What a press on the plan does, by what is under it and what is chosen in the Toolbox. */
export function pressesOf(hands: PlanHands): (event: PointerEvent) => void {
  const {
    room: element,
    shown,
    working,
    ids,
    elements,
    drawn,
    way,
    kind,
    showing,
    at,
    points,
    one,
    line,
    outline,
  } = hands;
  const { placeOf, taken, placed, finish, setView, setPoints, setPointer, setDragged, setBand, setHandled } = hands;
  const { locked } = working;

  const pan = (event: PointerEvent): void => {
    const room = element.current;
    if (!room) {
      return;
    }
    const from = at;
    const menu = menuAfterPress(event);
    let went = false;
    follow(event, room, {
      move: (dx, dy) => {
        if (went || Math.hypot(dx, dy) >= STILL) {
          went = true;
          setView({ ...from, x: from.x + dx, y: from.y + dy });
        }
      },
      up: () => {
        menu(went);
      },
      cancel: () => {
        menu(true);
      },
    });
  };
  const frames = (event: PointerEvent): void => {
    const room = element.current;
    const from = placeOf(event);
    const adds = addsToSelection(event);
    let to: Vec2 | undefined;
    if (!room) {
      return;
    }
    follow(event, room, {
      move: (dx, dy, ev) => {
        if (to || Math.hypot(dx, dy) >= STILL) {
          to = placeOf(ev);
          setBand({ from, to });
        }
      },
      up: () => {
        setBand(undefined);
        const end = to;
        if (!end) {
          return;
        }
        const least: Vec2 = [Math.min(from[0], end[0]), Math.min(from[1], end[1])];
        const most: Vec2 = [Math.max(from[0], end[0]), Math.max(from[1], end[1])];
        /* what lies under everything, as a floor, is framed only as a whole, or each frame would hold it */
        const framed = drawn.filter(one =>
          one.look === 'slab' || one.look === 'space' || one.look === 'roof'
            ? one.least[0] >= least[0] && one.least[1] >= least[1] && one.most[0] <= most[0] && one.most[1] <= most[1]
            : one.least[0] <= most[0] && one.least[1] <= most[1] && one.most[0] >= least[0] && one.most[1] >= least[1],
        );
        const more = framed.map(one => one.id);
        shown.pick(pickedOf(adds ? joined(ids, more) : more));
      },
      cancel: () => {
        setBand(undefined);
      },
    });
  };
  const drags = (event: PointerEvent, id: string): void => {
    const room = element.current;
    if (!room) {
      return;
    }
    const adds = addsToSelection(event);
    const had = ids.includes(id);
    const moving = had ? ids : adds ? [...ids, id] : [id];
    if (!had && !adds) {
      shown.pick(id);
    }
    const from = placeOf(event);
    let by: Vec2 | undefined;
    follow(event, room, {
      move: (dx, dy, ev) => {
        if (locked || (!by && Math.hypot(dx, dy) < STILL)) {
          return;
        }
        const to = placeOf(ev);
        const step = ev.altKey ? 100 : 10;
        const round = (value: number): number => Math.round(value * step) / step || 0;
        const [x, y] = [round(to[0] - from[0]), round(to[1] - from[1])];
        by = ev.shiftKey ? (Math.abs(x) > Math.abs(y) ? [x, 0] : [0, y]) : [x, y];
        setDragged(by);
      },
      up: () => {
        setDragged(undefined);
        const went = by;
        if (went?.[0] || went?.[1]) {
          const some = moving.filter(one => elements.some(other => other.id === one));
          change(working, edit => {
            edit.move(some, went[0], went[1]);
            return undefined;
          });
        } else if (adds) {
          shown.pick(pickedOf(toggled(ids, id)));
        } else if (had && !went) {
          shown.pick(id);
        }
      },
      cancel: () => {
        setDragged(undefined);
      },
    });
  };
  const reshapes = (event: PointerEvent, index: number, makes: boolean): void => {
    const room = element.current;
    if (!room || !one) {
      return;
    }
    const was = line ?? outline ?? [];
    const beside = line ? was[1 - index] : was[(index + was.length - (makes ? 0 : 1)) % was.length];
    let to: Vec2 | undefined;
    follow(event, room, {
      move: (dx, dy, ev) => {
        if (to || Math.hypot(dx, dy) >= STILL) {
          to = taken(placeOf(ev), ev, beside, one.id);
          setHandled({ index, makes, at: to });
        }
      },
      up: () => {
        setHandled(undefined);
        if (!to) {
          return;
        }
        const next = reshaped(was, { index, makes, at: to });
        const [start, end] = next;
        change(working, edit => {
          if (line && start && end) {
            edit.setLine(one.id, start, end);
          } else {
            edit.setOutline(one.id, next);
          }
          return undefined;
        });
      },
      cancel: () => {
        setHandled(undefined);
      },
    });
  };

  const pressed = (event: PointerEvent): void => {
    element.current?.closest<HTMLElement>('.tool')?.focus({ preventScroll: true });
    if (kind && points.length && event.button) {
      /* a right click ends what is drawn, whichever button moves the canvas */
      const menu = menuAfterPress(event);
      setTimeout(() => {
        menu(true);
      }, 0);
      finish(points);
      return;
    }
    if (movesFromAnywhere(event, spaceHeld())) {
      pan(event);
      return;
    }
    if (event.button !== 0) {
      return;
    }
    if (kind) {
      const room = element.current;
      const to = taken(placeOf(event), event, points.at(-1));
      const first = !points.length;
      placed(to);
      if (room && first && LINES.has(way)) {
        /* a wall can be drawn with one drag as well */
        follow(event, room, {
          move: (_dx, _dy, ev) => {
            setPointer(taken(placeOf(ev), ev, to));
          },
          up: ev => {
            const end = taken(placeOf(ev), ev, to);
            const far = Math.hypot(ev.clientX - event.clientX, ev.clientY - event.clientY);
            if (far > NEAR * 2 && spanOf(to, end).long > 0.01) {
              make(working, edit =>
                way === 'beam'
                  ? edit.addBeam(to, end, givenFor(edit.model, kind, showing))
                  : edit.addWall(to, end, givenFor(edit.model, kind, showing)),
              );
              setPoints(way === 'beam' ? [] : [to, end]);
            }
          },
        });
      }
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    const handle = target?.closest<SVGElement>('[data-handle]');
    const id = target?.closest<SVGElement>('[data-el]')?.dataset.el;
    if (handle) {
      reshapes(event, Number(handle.dataset.handle), handle.dataset.makes === 'true');
    } else if (id) {
      drags(event, id);
    } else {
      besideEverything(event, () => {
        shown.pick('');
      });
      if (framesOnEmpty(event, spaceHeld())) {
        frames(event);
      } else {
        pan(event);
      }
    }
  };
  return pressed;
}
