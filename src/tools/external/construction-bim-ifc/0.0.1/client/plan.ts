/* What the plan does (plan.tsx draws it): the view of it, which the wheel zooms and the button of every canvas moves,
   and the gestures on it: selecting, moving, dragging the ends of a wall or the corners of an outline, and drawing what
   the Toolbox offers. The plane of the plan is in metres, with y down as a page has it: a place of the model is turned
   over once, in here. Nothing is written until a gesture ends, and each gesture is one step of Undo. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  besideEverything,
  follow,
  framesOnEmpty,
  joined,
  menuAfterPress,
  movesFromAnywhere,
  pickedOf,
  SELECT,
  spaceHeld,
  toggled,
  wheelTurn,
  zoomedAround,
  type PlaneView,
  type Presence,
  type Shown,
} from '../../../../../core/client/common/tool/kit';
import { DEFAULTS, type KindName } from '../model/edits';
import { elementsOf, storeysOf, type Element } from '../model/elements';
import type { Model } from '../model/model';
import type { Vec2 } from '../model/vectors';
import { metres } from '../model/words';
import { givenFor, kindIn, put, showingOf, typesFor } from './operations';
import { boxOf, closes, planOf, snapped, spanOf, wallNear, type Drawn } from './floor';
import { change, make, type Box } from './working';

/* how far the plan is zoomed out and in, in pixels a metre */
const LIMITS = { least: 0.2, most: 2000 };
/* how near the pointer is to something for it to be taken there, in pixels */
const NEAR = 10;
/* a press that moves less than this is a click */
const STILL = 4;
const OUTLINES = new Set(['slab', 'space', 'roof']);
const LINES = new Set(['wall', 'beam']);

/** Points as the path of an outline, closed or not. */
export const pathOf = (points: readonly Vec2[], closed = true): string =>
  points.map(([x, y], at) => `${at ? 'L' : 'M'}${metres(x)} ${metres(-y)}`).join('') + (closed ? 'z' : '');

export interface PlanProps {
  readonly shown: Shown<Box>;
  readonly model: Model;
  readonly ids: readonly string[];
  readonly storey: string | undefined;
  readonly shared: Presence | null;
  readonly menu: (key: string, x: number, y: number) => void;
}
/** A handle on what is selected: an end of a line, a corner, or the middle of a side, which makes a corner. */
export interface Handle {
  readonly at: Vec2;
  readonly index: number;
  readonly makes: boolean;
}
export interface PlanLooks {
  readonly room: (element: HTMLDivElement | null) => void;
  readonly view: PlaneView;
  readonly size: { readonly width: number; readonly height: number };
  readonly drawn: readonly Drawn[];
  readonly beneath: readonly Drawn[];
  readonly ids: ReadonlySet<string>;
  /* how far what is selected is dragged, on the plane */
  readonly dragged: Vec2 | undefined;
  readonly handles: readonly Handle[];
  readonly grid: { readonly step: number; readonly strong: number };
  readonly pressed: (event: PointerEvent) => void;
  readonly moved: (event: PointerEvent) => void;
  readonly left: () => void;
  readonly doubled: () => void;
  readonly context: (event: MouseEvent) => void;
  readonly band: { readonly from: Vec2; readonly to: Vec2 } | undefined;
  /* what is being drawn: its places so far with the pointer's, and what that measures */
  readonly drawing: {
    readonly points: readonly Vec2[];
    readonly pointer: Vec2 | undefined;
    readonly closed: boolean;
    readonly said: string;
    /* the outline of what a click would put there */
    readonly ghost: readonly Vec2[] | undefined;
    readonly thick: number;
  };
  readonly tool:
    | {
        readonly hint: string;
        readonly types: ReadonlyArray<{ readonly id: string; readonly name: string }>;
        readonly type: string;
        readonly choose: (type: string) => void;
        readonly done: (() => void) | undefined;
      }
    | undefined;
  readonly zoom: {
    readonly out: (() => void) | undefined;
    readonly into: (() => void) | undefined;
    readonly fit: () => void;
  };
  readonly others: ReadonlyArray<{
    readonly who: Presence['others'][number];
    readonly boxes: ReadonlyArray<{ x: number; y: number; width: number; height: number }>;
  }>;
  readonly empty: boolean;
}

/** What is being drawn or dragged is let go; whether there was anything. The page's Escape asks it. */
export const ends = new Map<string, () => boolean>();

const HINTS: Readonly<Record<string, string>> = {
  wall: 'Click where the wall starts, then at each corner. Double-click, right-click or Esc ends it.',
  beam: 'Click where the beam starts, and where it ends.',
  slab: 'Click each corner of the slab, and the first one again to close it.',
  space: 'Click each corner of the room, and the first one again to close it.',
  roof: 'Click each corner of the roof, and the first one again to close it.',
  door: 'Click on a wall to put a door in it.',
  window: 'Click on a wall to put a window in it.',
};
/* the box a thing would stand in, by its first measures */
function ghostOf(entry: string, kind: KindName, at: Vec2): Vec2[] {
  const { Width = 1, Depth = 1, Length = 8, Span = 6, Steps = 16, Tread = 0.27 } = DEFAULTS[kind];
  const [x, y] = at;
  const [from, to, half] =
    entry === 'stair'
      ? [0, Steps * Tread, Width / 2]
      : entry === 'gable'
        ? [-Length / 2, Length / 2, Span / 2]
        : [-Width / 2, Width / 2, Depth / 2];
  return [
    [x + from, y - half],
    [x + to, y - half],
    [x + to, y + half],
    [x + from, y + half],
  ];
}
/* the lines of the grid: a step that is a hand wide on the screen at most */
const gridFor = (k: number): { step: number; strong: number } => {
  const step = [0.1, 0.5, 1, 5, 10, 50, 100].find(one => one * k >= 9) ?? 500;
  return { step, strong: step * (step === 0.1 || step === 1 || step === 10 || step === 100 ? 10 : 2) };
};
const fitted = (
  box: { least: Vec2; most: Vec2 } | undefined,
  { width, height }: { width: number; height: number },
): PlaneView => {
  const { least, most } = box ?? { least: [-5, -4] satisfies Vec2, most: [5, 4] satisfies Vec2 };
  const [wide, high] = [Math.max(1, most[0] - least[0]), Math.max(1, most[1] - least[1])];
  const k = Math.max(LIMITS.least, Math.min(200, (width - 64) / wide, (height - 110) / high));
  return { k, x: width / 2 - ((least[0] + most[0]) / 2) * k, y: height / 2 + ((least[1] + most[1]) / 2) * k };
};

/** What the plan holds and does. */
export function usePlan(props: PlanProps): PlanLooks {
  const { shown, model, storey, ids, shared } = props;
  const { host, item, locked } = shown;
  const way = shown.way ?? SELECT;
  const kind = locked ? undefined : kindIn(way);
  const lookName = `bim-plan:${item.id}`;
  const element = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setViewNow] = useState<PlaneView | undefined>(
    () => host.shell.looked(lookName) as PlaneView | undefined,
  );
  const [points, setPoints] = useState<readonly Vec2[]>([]);
  const [pointer, setPointer] = useState<Vec2 | undefined>();
  const [dragged, setDragged] = useState<Vec2 | undefined>();
  const [band, setBand] = useState<{ from: Vec2; to: Vec2 } | undefined>();
  const [handled, setHandled] = useState<{ index: number; makes: boolean; at: Vec2 } | undefined>();
  const [, setChosen] = useState(0);
  const elements = useMemo(
    () => elementsOf(model).filter(one => storey === undefined || (one.storey ?? '') === storey),
    [model, storey],
  );
  const drawn = useMemo(() => planOf(model, storey), [model, storey]);
  const beneath = useMemo(() => {
    const storeys = storeysOf(model);
    const under = storeys[storeys.findIndex(one => one.id === storey) - 1];
    return under ? planOf(model, under.id).filter(one => one.look === 'wall' || one.look === 'post') : [];
  }, [model, storey]);
  const at = view ?? fitted(boxOf(drawn), size);
  const showing = showingOf(item.id);
  showing.storey = storey;

  const setView = (to: PlaneView): void => {
    setViewNow(to);
    host.shell.look(lookName, to);
  };
  /* what a listener that outlives a drawing reads, as it is at the latest one */
  const now = useRef({ at, points, way, kind, setView, props });
  now.current = { at, points, way, kind, setView, props };

  const placeOf = (event: { clientX: number; clientY: number }): Vec2 => {
    const box = element.current?.getBoundingClientRect();
    const { x, y, k } = now.current.at;
    return [(event.clientX - (box?.left ?? 0) - x) / k, -(event.clientY - (box?.top ?? 0) - y) / k];
  };
  const working = { host, item, change: shown.change, locked };
  const reach = NEAR / at.k;
  const taken = (p: Vec2, event: { altKey: boolean; shiftKey: boolean }, from?: Vec2, but?: string): Vec2 => {
    const to = snapped(elements, p, { reach, from, but, free: event.altKey });
    if (!event.shiftKey || !from) {
      return to;
    }
    /* Shift keeps the line level or upright */
    return Math.abs(p[0] - from[0]) > Math.abs(p[1] - from[1]) ? [to[0], from[1]] : [from[0], to[1]];
  };

  /* ---- the room ---- */

  const wheeled = useRef((event: WheelEvent): void => {
    event.preventDefault();
    const box = element.current?.getBoundingClientRect();
    const { at: from, setView: set } = now.current;
    const turn = wheelTurn(event);
    set(
      turn.does === 'move'
        ? { ...from, x: from.x + turn.dx, y: from.y + turn.dy }
        : zoomedAround(from, turn.factor, event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0), LIMITS),
    );
  });
  useEffect(() => {
    const room = element.current;
    if (!room) {
      return undefined;
    }
    const watching = new ResizeObserver(() => {
      setSize({ width: room.clientWidth, height: room.clientHeight });
    });
    watching.observe(room);
    const listens = wheeled.current;
    room.addEventListener('wheel', listens, { passive: false });
    showing.onPlan = (x, y) => {
      const box = room.getBoundingClientRect();
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
        ? snapped([], placeOf({ clientX: x, clientY: y }), { reach: 0 })
        : undefined;
    };
    return () => {
      watching.disconnect();
      room.removeEventListener('wheel', listens);
      showing.onPlan = undefined;
    };
  }, [item.id]);

  /* what is drawn halfway is let go once another way is chosen or another storey shows */
  useEffect(() => {
    setPoints([]);
    setPointer(undefined);
  }, [way, storey, item.id]);
  useEffect(() => {
    ends.set(item.id, () => {
      if (!now.current.points.length) {
        return false;
      }
      setPoints([]);
      return true;
    });
    return () => {
      ends.delete(item.id);
    };
  }, [item.id]);

  /* where the page looks, told to the others, and taken over from the one who is followed */
  const middle = { x: (size.width / 2 - at.x) / at.k, y: (size.height / 2 - at.y) / at.k, zoom: at.k };
  useEffect(() => {
    if (shared && size.width) {
      host.collaboration.report(item, { view: middle });
    }
  }, [!!shared, middle.x, middle.y, middle.zoom, size.width]);
  const followed = shared?.following?.view;
  useEffect(() => {
    if (followed && size.width) {
      const { x, y, zoom: k } = followed;
      setViewNow({ k, x: size.width / 2 - x * k, y: size.height / 2 - y * k });
    }
  }, [followed?.x, followed?.y, followed?.zoom, size.width]);

  /* ---- drawing ---- */

  const finish = (corners: readonly Vec2[]): void => {
    if (!kind) {
      return;
    }
    if (OUTLINES.has(way) && corners.length > 2) {
      make(working, edit =>
        edit.addOutline(way as 'slab' | 'space' | 'roof', corners, givenFor(edit.model, kind, showing)),
      );
    }
    setPoints([]);
  };
  const placed = (to: Vec2): void => {
    if (!kind) {
      return;
    }
    if (LINES.has(way)) {
      const from = points.at(-1);
      if (!from) {
        setPoints([to]);
        return;
      }
      if (spanOf(from, to).long < 0.01) {
        setPoints([]);
        return;
      }
      make(working, edit =>
        way === 'beam'
          ? edit.addBeam(from, to, givenFor(edit.model, kind, showing))
          : edit.addWall(from, to, givenFor(edit.model, kind, showing)),
      );
      /* walls go on from corner to corner until they come back to where they started */
      setPoints(way === 'beam' || closes(points, to, 0.001) ? [] : [...points, to]);
      return;
    }
    if (OUTLINES.has(way)) {
      if (closes(points, to, reach)) {
        finish(points);
      } else {
        setPoints([...points, to]);
      }
      return;
    }
    make(working, edit => put(edit, way, to, showing, Math.max(reach * 2, 0.2)));
  };

  /* ---- the pointer ---- */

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
  const one: Element | undefined =
    ids.length === 1 && !locked && !kind ? elements.find(other => other.id === ids[0]) : undefined;
  const line =
    one && (one.made === 'wall' || one.made === 'beam') && one.start && one.end ? [one.start, one.end] : undefined;
  const outline = one?.made === 'outline' ? one.outline : undefined;
  const reshaped = (index: number, makes: boolean, to: Vec2): Vec2[] => {
    const was = line ?? outline ?? [];
    return makes
      ? [...was.slice(0, index + 1), to, ...was.slice(index + 1)]
      : was.map((corner, place) => (place === index ? to : corner));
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
        const next = reshaped(index, makes, to);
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

  /* ---- what is drawn meanwhile ---- */

  const wallAt =
    kind && (way === 'door' || way === 'window') && pointer
      ? wallNear(elements, pointer, Math.max(reach * 2, 0.2))
      : undefined;
  const ghost = ((): Vec2[] | undefined => {
    if (!kind || !pointer || LINES.has(way) || OUTLINES.has(way)) {
      return undefined;
    }
    if (way === 'door' || way === 'window') {
      const { wall, along } = wallAt ?? {};
      if (!wall?.start || !wall.end || along === undefined) {
        return undefined;
      }
      const long = spanOf(wall.start, wall.end).long || 1;
      const [x, y] = [(wall.end[0] - wall.start[0]) / long, (wall.end[1] - wall.start[1]) / long];
      const { Width = 1 } = DEFAULTS[kind];
      const half = (wall.dims.Thickness ?? 0.2) / 2 + 0.02;
      const from = Math.max(0, Math.min(long - Width, along - Width / 2));
      const spot = (a: number, b: number): Vec2 => [
        (wall.start?.[0] ?? 0) + x * a - y * b,
        (wall.start?.[1] ?? 0) + y * a + x * b,
      ];
      return [spot(from, -half), spot(from + Width, -half), spot(from + Width, half), spot(from, half)];
    }
    return ghostOf(way, kind, pointer);
  })();
  const last = points.at(-1);
  const said = ((): string => {
    if (handled && line) {
      const [a, b] = reshaped(handled.index, handled.makes, handled.at);
      return a && b ? `${metres(spanOf(a, b).long)} m` : '';
    }
    if (dragged) {
      return `${metres(dragged[0])}, ${metres(dragged[1])} m`;
    }
    if (wallAt?.wall.start && wallAt.wall.end) {
      return `${metres(wallAt.along)} m along ${wallAt.wall.name || 'the wall'}`;
    }
    return kind && last && pointer ? `${metres(spanOf(last, pointer).long)} m` : '';
  })();
  const handles: Handle[] = handled
    ? []
    : line
      ? line.map((place, index) => ({ at: place, index, makes: false }))
      : (outline ?? []).flatMap((place, index, all) => [
          { at: place, index, makes: false },
          { at: spanOf(place, all[(index + 1) % all.length] ?? place).at, index, makes: true },
        ]);
  const types = kind ? typesFor(model, kind) : [];
  const zoomed = (factor: number): void => {
    setView(zoomedAround(at, factor, size.width / 2, size.height / 2, LIMITS));
  };
  const boxes = new Map(drawn.map(some => [some.id, some]));
  return {
    room: room => {
      element.current = room;
    },
    view: at,
    size,
    drawn,
    beneath,
    ids: new Set(ids),
    dragged,
    handles,
    grid: gridFor(at.k),
    pressed,
    moved: event => {
      const place = placeOf(event);
      if (shared) {
        host.collaboration.report(item, { pointer: { x: place[0], y: -place[1] } });
      }
      if (kind) {
        setPointer(way === 'door' || way === 'window' ? place : taken(place, event, last));
      }
    },
    left: () => {
      setPointer(undefined);
      if (shared) {
        host.collaboration.report(item, { pointer: null });
      }
    },
    doubled: () => {
      if (kind) {
        finish(points);
      }
    },
    context: event => {
      event.preventDefault();
      const target = event.target instanceof Element ? event.target : null;
      props.menu(target?.closest<SVGElement>('[data-el]')?.dataset.el ?? '', event.clientX, event.clientY);
    },
    band,
    drawing: {
      points: handled ? reshaped(handled.index, handled.makes, handled.at) : points,
      pointer: handled ? undefined : pointer,
      closed: handled ? !!outline : OUTLINES.has(way) && points.length > 1,
      said,
      ghost,
      thick: way === 'wall' && kind ? (DEFAULTS.wall.Thickness ?? 0.2) : 0,
    },
    tool: kind
      ? {
          hint: HINTS[way] ?? 'Click where it stands.',
          types,
          type: showing.types.get(kind) ?? '',
          choose: type => {
            showing.types.set(kind, type);
            setChosen(count => count + 1);
          },
          done: points.length
            ? () => {
                finish(points);
              }
            : undefined,
        }
      : undefined,
    zoom: {
      out:
        at.k > LIMITS.least
          ? () => {
              zoomed(1 / 1.2);
            }
          : undefined,
      into:
        at.k < LIMITS.most
          ? () => {
              zoomed(1.2);
            }
          : undefined,
      fit: () => {
        setView(fitted(boxOf(drawn), size));
      },
    },
    others: (shared?.others ?? []).map(who => ({
      who,
      boxes: who.selection.flatMap(id => {
        const box = boxes.get(id);
        return box
          ? [
              {
                x: box.least[0],
                y: -box.most[1],
                width: box.most[0] - box.least[0],
                height: box.most[1] - box.least[1],
              },
            ]
          : [];
      }),
    })),
    empty: !drawn.length && !points.length,
  };
}
