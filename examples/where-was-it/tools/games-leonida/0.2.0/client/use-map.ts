/* What the page of Leonida Scout holds while it is open: the map in 3D, the question that is asked and what it finds,
   and the route that is being drawn. What is kept is in the document; how a person looks at the map is kept in this
   browser. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  idsOf,
  joined,
  pickedOf,
  SELECT,
  type Shown,
  toggled,
} from '../../../../../core/client/portal/tool/kit';
import { threeKit } from '../../../../libraries/library-scene/0.0.1/client/public';
import type { At, Place, Route, ToolDocument } from '../document';
import type { Base } from '../model/base';
import { toGame } from '../model/base';
import { based, baseFrom, frameOf, type Full } from '../model/based';
import { keepBase } from './bases';
import { type Answer, answerTo, type Hint, hintsFor, regionAt } from '../model/ask';
import {
  addHeight,
  addPlace,
  addRoute,
  keepQuestion,
  moveBy,
  moveShore,
  setBase as layBase,
  stopsOf,
  whole,
} from '../model/edits';
import { type Ground, groundFor, heightAt } from '../model/ground';
import { isKind, kindOf } from '../model/kinds';
import { type By, type Trip, tripOf } from '../model/travel';
import { ROUTE_COLOURS } from './colours';
import { type Lined, type Looked, Stage } from './stage';

export const ROUTE_WAY = 'route';
export const SHORE_WAY = 'shore';
export const HEIGHT_ENTRY = 'height';
export type Listed = 'places' | 'routes' | 'questions';
/** What asks the map of an item a question from outside its page, as the Properties do. */
const asking = new Map<string, (ask: string) => void>();
/** Asks the map of an item a question, where it shows. */
export const askMap = (item: string, ask: string): void => {
  asking.get(item)?.(ask);
};
export const ASK_HELP = 'Ask the map: a word, or clues such as kind:wildlife  height>300  sees:"Radio mast"';
export const HELP: Readonly<Record<string, string>> = {
  [SELECT]: 'Drag with the right button to move the map, turn the wheel to zoom, drag the dial to look around.',
  route: 'Click the places to go along, one after the other.',
  shore: 'Drag a point of a shore to where the land ends.',
};
/** Whether the clues under the field show, and which of them is marked. */
export function useHints(): {
  open: boolean;
  setOpen: (open: boolean) => void;
  at: number;
  setAt: (at: number) => void;
} {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  return { open, setOpen, at, setAt };
}

/** A base map that can be laid under a map. */
export interface BaseFound {
  readonly folder: string;
  readonly origin: readonly [number, number];
  readonly wide: number;
}
export interface Mapped {
  readonly room: (element: HTMLDivElement | null) => void;
  readonly marks: (element: HTMLDivElement | null) => void;
  readonly compass: (element: HTMLElement | null) => void;
  readonly readout: (element: HTMLElement | null) => void;
  readonly doc: ToolDocument;
  /** The map on its base map, and the base map where it has one. */
  readonly full: Full;
  readonly base: Base | undefined;
  readonly ground: Ground;
  readonly ask: string;
  readonly answer: Answer;
  readonly hints: readonly Hint[];
  readonly trips: ReadonlyMap<string, Trip>;
  /** The route that is picked, with its trip. */
  readonly route: Route | undefined;
  readonly picked: readonly string[];
  readonly relief: boolean;
  readonly listed: Listed;
  readonly note: string;
  readonly locked: boolean;
  readonly way: string;
  /** The places a route is being drawn through. */
  readonly through: readonly string[];
  /** A place along the picked route that the pointer is at in its profile. */
  readonly along: At | undefined;
  setAsk: (ask: string) => void;
  keep: () => void;
  list: (listed: Listed) => void;
  unfold: () => void;
  /** The base maps beside the map, once they are asked for; and laying one under the map, or none. */
  readonly found: readonly BaseFound[] | undefined;
  findBases: () => void;
  lay: (to: BaseFound | undefined) => void;
  home: () => void;
  turned: (event: PointerEvent) => void;
  /** Picks something and goes to look at it. */
  go: (id: string) => void;
  /** Goes to look at a place of the base map from close by. */
  look: (at: At) => void;
  pressed: (id: string, event: PointerEvent) => void;
  finish: (by: By) => void;
  cancel: () => void;
  point: (along: At | undefined) => void;
  /** Whether the view flies along the picked route, and what starts or ends that. */
  readonly flying: boolean;
  flyAlong: () => void;
}
/** A place as it is said: in the meters of the game where the map says where it lies there, else on the sketch. */
export function whereSaid(doc: ToolDocument, spot: At): string {
  const frame = frameOf(doc);
  if (!frame) {
    return `${Math.round(spot[0])}, ${Math.round(spot[1])}`;
  }
  const [x, y] = toGame(frame, spot);
  return `x ${x}  y ${y}`;
}
const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** What the page of a map holds and does while it is open. */
export function useMap(shown: Shown<ToolDocument>): Mapped {
  const { host, item, change, locked, pick } = shown;
  const doc = useMemo(() => whole(shown.doc as ToolDocument | null), [shown.doc]);
  const [base, setBase] = useState<Base | undefined>(undefined);
  const [found, setFound] = useState<readonly BaseFound[] | undefined>(undefined);
  /* what is wrong with the base map, as long as it is: a problem of the item */
  const [unread, setUnread] = useState('');
  /* the map on its base map: what the ground, the questions and the routes are worked out for */
  const full = useMemo(() => based(doc, base), [doc, base]);
  const ground = useMemo(() => groundFor(full), [full]);
  const way = shown.way ?? SELECT;
  const element = useRef<HTMLDivElement | null>(null);
  const marks = useRef<HTMLDivElement | null>(null);
  const compass = useRef<HTMLElement | null>(null);
  const readout = useRef<HTMLElement | null>(null);
  const stage = useRef<Stage | null>(null);
  const now = useRef({ shown, doc, full, ground, way });
  now.current = { shown, doc, full, ground, way };
  const askName = `games-leonida-ask:${item.id}`;
  const lookName = `games-leonida:${item.id}`;
  const [ask, setAskNow] = useState(() => {
    const kept = host.shell.looked(askName);
    return typeof kept === 'string' ? kept : '';
  });
  const [listed, list] = useState<Listed>('places');
  const [relief, setRelief] = useState(() => !!(host.shell.looked(lookName) as Looked | undefined)?.relief);
  const [note, setNote] = useState('Unrolling the map');
  const [through, setThrough] = useState<readonly string[]>([]);
  const [along, point] = useState<At | undefined>(undefined);
  const [flying, setFlying] = useState(false);
  const picked = idsOf(shown.picked);

  const answer = useMemo(() => answerTo(ask, full), [ask, full]);
  const hints = useMemo(() => hintsFor(ask, full), [ask, full]);
  const trips = useMemo(
    () => new Map(doc.routes.map(route => [route.id, tripOf(ground, route.by, stopsOf(doc, route), base)] as const)),
    [doc, ground, base],
  );
  const route = doc.routes.find(one => picked.includes(one.id));
  const setAsk = (to: string): void => {
    host.shell.look(askName, to);
    setAskNow(to);
  };

  /* what was typed and is no question is a problem of the item, as long as it is typed */
  useEffect(() => {
    host.problems.report(item, [
      ...(unread ? [{ severity: 'error' as const, message: unread }] : []),
      ...answer.faults.map(message => ({
        severity: 'warning' as const,
        message: `The question cannot be asked: ${message}`,
      })),
    ]);
  }, [answer.faults.join('|'), unread]);
  useEffect(() => {
    asking.set(item.id, to => {
      setAsk(to);
      list('places');
    });
    return () => {
      asking.delete(item.id);
      host.problems.report(item, []);
    };
  }, [item.id]);

  const looked = (): void => {
    const looks = stage.current?.looked();
    if (looks && compass.current) {
      compass.current.style.transform = `rotate(${(looks.yaw * 180) / Math.PI}deg)`;
    }
    setRelief(!!looks?.relief);
  };
  /* a flight along a route shows where it is, on the map and in the profile under it */
  const flown = (spot: At | undefined): void => {
    point(spot);
    setFlying(!!spot);
  };
  const over = (spot: At | undefined): void => {
    if (readout.current) {
      const here = now.current;
      readout.current.textContent = spot
        ? `${whereSaid(here.doc, spot)}   ${Math.round(heightAt(here.ground, spot))} m   ${regionAt(here.full.regions, spot)?.name ?? ''}`
        : '';
    }
  };
  /* a click on the map puts there what is chosen in the Toolbox, and else picks nothing */
  const clicked = (spot: At): void => {
    const { shown: latest, way: chosen } = now.current;
    if (latest.locked || chosen === SELECT || chosen === ROUTE_WAY || chosen === SHORE_WAY) {
      latest.pick('');
      return;
    }
    let made = '';
    void latest.change(
      held => {
        made = putOn(held, chosen, spot);
      },
      () => made,
    );
    latest.choose?.(SELECT);
  };
  const framed = (left: number, top: number, right: number, bottom: number, adds: boolean): void => {
    const within = [...(marks.current?.querySelectorAll<HTMLElement>('[data-id]') ?? [])].filter(mark => {
      const box = mark.getBoundingClientRect();
      return box.width > 0 && box.left >= left && box.right <= right && box.top >= top && box.bottom <= bottom;
    });
    const ids = within.flatMap(mark => mark.dataset.id ?? []);
    now.current.shown.pick(pickedOf(adds ? joined(idsOf(now.current.shown.picked), ids) : ids));
  };

  useEffect(() => {
    const room = element.current;
    let left = false;
    if (room) {
      threeKit()
        .then(kit => {
          if (left) {
            return;
          }
          const made = new Stage(
            room,
            kit,
            { clicked, framed, over, looked, flown },
            host.shell.looked(lookName) as Looked | undefined,
          );
          made.marks = marks.current;
          stage.current = made;
          made.show(now.current.ground);
          if (!host.shell.looked(lookName)) {
            made.home();
          }
          looked();
          setNote('');
        })
        .catch((error: unknown) => {
          setNote('');
          host.problems.failed(item, `The map cannot be drawn: ${said(error)}`);
        });
    }
    return () => {
      left = true;
      if (stage.current) {
        host.shell.look(lookName, stage.current.looked());
        stage.current.dispose();
        stage.current = null;
      }
    };
  }, [item.id]);

  /* the base map is a folder of files beside the map: the service reads them, once for the folder a map names */
  useEffect(() => {
    let left = false;
    if (!doc.base) {
      keepBase(item.id, undefined);
      setBase(undefined);
      setUnread('');
      return undefined;
    }
    const read = async (): Promise<Base | undefined> => {
      const { parts } = await host.service.call<{ parts: string[] }>(item, 'base');
      const texts: string[] = [];
      for (const part of parts) {
        texts.push((await host.service.call<{ text: string }>(item, 'base', { part })).text);
      }
      return baseFrom(now.current.doc, texts);
    };
    read().then(
      made => {
        if (!left) {
          keepBase(item.id, made);
          setBase(made);
          if (made) {
            stage.current?.home();
          }
          setUnread(made ? '' : `The base map "${doc.base ?? ''}" cannot be read: is its folder beside the map?`);
        }
      },
      (error: unknown) => {
        if (!left) {
          setUnread(`The base map cannot be read: ${said(error)}`);
        }
      },
    );
    return () => {
      left = true;
    };
  }, [doc.base, doc.origin?.join(','), doc.wide]);
  /* a flight is along the picked route: with another thing picked, or none, it ends */
  useEffect(() => {
    if (!route && stage.current?.flying) {
      stage.current.land();
    }
  }, [route?.id]);
  /* whoever changed the document, a person here or elsewhere or the agent, the map shows it as it is now */
  useEffect(() => {
    stage.current?.show(ground);
    stage.current?.base(base);
  }, [ground, base, note]);
  useEffect(() => {
    stage.current?.light(ask.trim() && !answer.faults.length ? answer.where : undefined);
  }, [answer, note]);
  useEffect(() => {
    const drawn: Lined[] = doc.routes.flatMap(one => {
      const trip = trips.get(one.id);
      const colour = ROUTE_COLOURS[one.by] ?? '#fff';
      return trip
        ? [{ id: one.id, points: trip.points, colour, picked: picked.includes(one.id), flies: one.by === 'air' }]
        : [];
    });
    const stops = through.flatMap(id => {
      const stop = doc.places.find(one => one.id === id);
      return stop ? [stop.at] : [];
    });
    stage.current?.line(
      stops.length > 1 ? [...drawn, { id: 'through', points: stops, colour: '#ffffff', dashed: true }] : drawn,
    );
  });
  useEffect(() => {
    if (way !== ROUTE_WAY && through.length) {
      setThrough([]);
    }
  }, [way]);

  const place = (id: string): Place | undefined => doc.places.find(one => one.id === id);
  const go = (id: string): void => {
    pick(id);
    const at = place(id)?.at ?? doc.heights.find(one => one.id === id)?.at ?? trips.get(id)?.points[0];
    if (at) {
      stage.current?.fly({
        x: at[0],
        y: at[1],
        distance: Math.min(stage.current.looked().distance, place(id) ? 1500 : 2600),
      });
    }
  };
  const look = (at: At): void => {
    stage.current?.fly({ x: at[0], y: at[1], distance: Math.min(stage.current.looked().distance, 420) });
  };
  /* a press on something that stands on the map: it is picked, added to a route that is drawn, or dragged elsewhere */
  const pressed = (id: string, event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    if (way === ROUTE_WAY) {
      if (place(id)) {
        setThrough(toggled(through, id));
      }
      return;
    }
    const ids = addsToSelection(event) ? toggled(picked, id) : picked.includes(id) ? picked : [id];
    pick(pickedOf(ids));
    const mark = event.currentTarget as HTMLElement;
    const live = stage.current;
    if (locked || !live) {
      return;
    }
    const from = { x: event.clientX, y: event.clientY, at: [Number(mark.dataset.x), Number(mark.dataset.y)] as At };
    let to: At | undefined;
    mark.setPointerCapture(event.pointerId);
    const moved = (next: PointerEvent): void => {
      if (Math.hypot(next.clientX - from.x, next.clientY - from.y) < 5 && !to) {
        return;
      }
      to = live.spotAt(next.clientX, next.clientY) ?? to;
      if (to) {
        mark.dataset.x = String(to[0]);
        mark.dataset.y = String(to[1]);
        mark.classList.add('dragged');
        live.draw();
      }
    };
    const letGo = (): void => {
      mark.removeEventListener('pointermove', moved);
      mark.removeEventListener('pointerup', letGo);
      mark.removeEventListener('pointercancel', letGo);
      mark.classList.remove('dragged');
      if (!to) {
        return;
      }
      const [dx, dy] = [to[0] - from.at[0], to[1] - from.at[1]];
      const shore = /^shore:(.+):(\d+)$/.exec(id);
      const spot = to;
      void change(held => {
        if (shore) {
          moveShore(held, shore[1] ?? '', Number(shore[2]), spot);
        } else {
          moveBy(held, ids.includes(id) ? ids : [id], dx, dy);
        }
      });
    };
    mark.addEventListener('pointermove', moved);
    mark.addEventListener('pointerup', letGo);
    mark.addEventListener('pointercancel', letGo);
  };
  /* the dial turns the map by as much as it is dragged */
  const turned = (event: PointerEvent): void => {
    const dial = event.currentTarget as HTMLElement;
    let [x, y] = [event.clientX, event.clientY];
    event.preventDefault();
    dial.setPointerCapture(event.pointerId);
    const moved = (next: PointerEvent): void => {
      stage.current?.turn((x - next.clientX) * 0.008, (next.clientY - y) * 0.006);
      [x, y] = [next.clientX, next.clientY];
    };
    const done = (): void => {
      dial.removeEventListener('pointermove', moved);
      dial.removeEventListener('pointerup', done);
      dial.removeEventListener('pointercancel', done);
    };
    dial.addEventListener('pointermove', moved);
    dial.addEventListener('pointerup', done);
    dial.addEventListener('pointercancel', done);
  };

  return {
    room: to => {
      element.current = to;
    },
    marks: to => {
      marks.current = to;
      if (stage.current) {
        stage.current.marks = to;
        stage.current.draw();
      }
    },
    compass: to => {
      compass.current = to;
    },
    readout: to => {
      readout.current = to;
    },
    doc,
    full,
    base,
    ground,
    ask,
    answer,
    hints,
    trips,
    route,
    picked,
    relief,
    listed,
    note,
    locked,
    way,
    through,
    along,
    setAsk,
    look,
    flying,
    flyAlong: () => {
      const trip = route && trips.get(route.id);
      if (stage.current?.flying) {
        stage.current.land();
      } else if (trip && trip.points.length > 1) {
        stage.current?.flyAlong(trip.points);
      }
    },
    keep: () => {
      let made = '';
      void change(
        held => {
          made = keepQuestion(held, ask).id;
        },
        () => made,
      );
      list('questions');
    },
    list,
    found,
    findBases: () => {
      host.service.call<{ found: BaseFound[] }>(item, 'bases').then(
        answer => {
          setFound(answer.found);
        },
        () => {
          setFound([]);
        },
      );
    },
    lay: to => {
      void change(held => {
        layBase(held, to);
      });
    },
    unfold: () => {
      const at = full.heights.reduce<At | undefined>(
        (best, one) => (!best || one.meters > heightAt(ground, best) ? one.at : best),
        undefined,
      );
      stage.current?.unfold(!relief, at);
    },
    home: () => stage.current?.home(),
    turned,
    go,
    pressed,
    finish: by => {
      let made = '';
      void change(
        held => {
          made = addRoute(held, through, by, '', true).id;
        },
        () => made,
      );
      setThrough([]);
      shown.choose?.(SELECT);
      list('routes');
    },
    cancel: () => {
      setThrough([]);
      shown.choose?.(SELECT);
    },
    point,
  };
}
/** Puts on the map what was taken from the Toolbox, at a place, and answers its id. */
export function putOn(doc: ToolDocument, entry: string, at: At): string {
  if (entry === HEIGHT_ENTRY) {
    const here = Math.round(heightAt(groundFor(whole(doc)), at) / 10) * 10;
    return addHeight(doc, at, Math.max(50, here + 50), 'seen').id;
  }
  if (isKind(entry)) {
    return addPlace(doc, { name: kindOf(entry).name, kind: entry, at, sure: 'seen' }).id;
  }
  return '';
}
