/* What the plan does (plan.tsx draws it): the view of it, which the wheel zooms and the button of every canvas moves,
   and the gestures on it: selecting, moving, dragging the ends of a wall or the corners of an outline, and drawing what
   the Toolbox offers. The plane of the plan is in meters, with y down as a page has it: a place of the model is turned
   over once, in here. Nothing is written until a gesture ends, and each gesture is one step of Undo. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  SELECT,
  wheelTurn,
  zoomedAround,
  type PlaneView,
  type Presence,
  type Shown,
} from '../../../../../../core/client/portal/tool/kit';
import { elementsOf, storeysOf, type Element } from '../../format/elements';
import { DEFAULTS } from '../../format/schema/kinds';
import type { Model } from '../../format/model';
import type { Vec2 } from '../../format/shapes/vectors';
import { metres } from '../../format/words';
import { boxOf, closes, planOf, snapped, spanOf, wallNear, type Drawn } from './floor';
import { givenFor, kindIn, put, showingOf, typesFor } from '../operations';
import type { PlanLooks } from './plan-looks';
import {
  fitted,
  ghostAt,
  gridFor,
  handlesOf,
  HINTS,
  LIMITS,
  LINES,
  NEAR,
  othersOn,
  OUTLINES,
  reshaped,
} from './plan-parts';
import { pressesOf } from './plan-press';
import { make, type Box } from '../working';

export interface PlanProps {
  readonly shown: Shown<Box>;
  readonly model: Model;
  readonly ids: readonly string[];
  readonly storey: string | undefined;
  readonly shared: Presence | null;
  readonly menu: (key: string, x: number, y: number) => void;
}

/** What is being drawn or dragged is let go; whether there was anything. The page's Escape asks it. */
const ends = new Map<string, () => boolean>();
/* what ends the drawing under way in the plan of an item */
export const endOf = (key: string): (() => boolean) | undefined => ends.get(key);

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

  const one: Element | undefined =
    ids.length === 1 && !locked && !kind ? elements.find(other => other.id === ids[0]) : undefined;
  const line =
    one && (one.made === 'wall' || one.made === 'beam') && one.start && one.end ? [one.start, one.end] : undefined;
  const outline = one?.made === 'outline' ? one.outline : undefined;
  const pressed = pressesOf({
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
    placeOf,
    taken,
    placed,
    finish,
    setView,
    setPoints,
    setPointer,
    setDragged,
    setBand,
    setHandled,
  });

  /* ---- what is drawn meanwhile ---- */

  const corners = handled ? reshaped(line ?? outline ?? [], handled) : points;
  const wallAt =
    kind && (way === 'door' || way === 'window') && pointer
      ? wallNear(elements, pointer, Math.max(reach * 2, 0.2))
      : undefined;
  const ghost = ghostAt(way, kind, pointer, wallAt);
  const last = points.at(-1);
  const said = ((): string => {
    if (handled && line) {
      const [a, b] = corners;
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
  const handles = handled ? [] : handlesOf(line, outline);
  const types = kind ? typesFor(model, kind) : [];
  const zoomed = (factor: number): void => {
    setView(zoomedAround(at, factor, size.width / 2, size.height / 2, LIMITS));
  };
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
      points: corners,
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
    others: othersOn(shared, drawn),
    empty: !drawn.length && !points.length,
  };
}

/* whether a room is large enough on the page for its label: seen from far off the labels would lie over each other */
export const fits = ({ least, most }: Drawn, k: number): boolean =>
  (most[0] - least[0]) * k > 70 && (most[1] - least[1]) * k > 30;
