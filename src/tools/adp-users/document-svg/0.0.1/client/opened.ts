/* Designer: an SVG drawing (Peter, 2026-12-22). The drawing shows on its page as a browser draws it (paper.ts), over it
   what is selected with its handles (opened.tsx), and it is worked on as in the drawing programs people know:

   - with Select a click selects an element, Shift or Ctrl adds, a frame selects what it touches, and a drag moves what
     is selected; its handles resize it (Shift keeps its proportions, Alt its middle) and turn it (Shift in steps). A
     double click on a group goes into it, on a text types in it, and Escape goes back out;
   - with Points the points of a path, a line or a polygon are dragged, added and taken away;
   - the other entries of the Toolbox draw something new (primitives.ts, draw.ts), by a drag or a click;
   - the Edit menu copies, pastes and orders, the context menu groups, lines up and flips, and the Properties say and set
     the rest (properties.ts).

   Every change is made in the text of the file by splices (format/edit.ts), as one step of Undo, so everything it is not
   about stays as another program wrote it, and two people who share a drawing change it together as text (spec 102).
   What is wrong in the file, and what of it is not shown here, is listed in the Problems. */
import type { RefObject } from 'preact';
import type { Collaborator, HeldSelect } from '../../../../../core/client/common/tool/kit';
import { h, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  addsToSelection,
  follow,
  joined,
  KEYS,
  middleOf as sightOf,
  onPlane,
  pickedOf,
  SELECT,
  selectingOf,
  showMiddle,
  still,
  take,
  toggled,
  toolBy,
  useHeldSelect,
  wayOfKey,
  type Doing,
  type Edits,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
} from '../../../../../core/client/common/tool/kit';
import type { SvgBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import {
  added,
  addedShape,
  copied,
  duplicated,
  fitted,
  grouped,
  ordered,
  pasted,
  pathOf,
  setPath,
  setText,
  toPath,
  ungrouped,
  without,
  type CopiedSvg,
  type Edited,
  type NewShape,
  type Ordering,
} from '../format/edit';
import { linesOf } from '../format/geometry';
import {
  angleOf,
  boxOf,
  boxOnto,
  IDENTITY,
  inverse,
  middleOf,
  moved,
  onto,
  said,
  scaled,
  times,
  turned,
  writeTransform,
  type Box,
  type Matrix,
  type Point,
} from '../format/matrix';
import {
  pointsOf,
  nearest,
  withCurve,
  withoutPoint,
  withPoint,
  withPointAdded,
  writeSegments,
  type PathPoint,
  type Segment,
} from '../format/path';
import {
  isGroup,
  isShape,
  matrixIn,
  nameOf,
  ownMatrix,
  valueOf,
  viewOf,
  type SvgDocument,
  type SvgNode,
} from '../format/read';
import { lengthOf } from '../format/style';
import { each, matrixOf, topmost, transformed } from '../format/transform';
import { newSvgId } from '../format/write';
import { escaped } from '../../../../libraries/library-xml/0.0.1/public';
import { present } from '../../../../../core/platform/present';
import { dragged, outline, pathThrough, type Anchor } from './draw';
import { frameOf, handlesOf, handleAt, resizing, turnHandle, turning, type Handle } from './operations';
import { Paper, type Placed } from './paper';
import { boxesOf, lineUps, severalOf, sheetOf } from './properties';
import { boxNow, measuredBy, readOf, saidOf } from './shared';
import { lookOf, shapeAt, textSizeOf } from './primitives';
import { drawsNew, POINTS, WAYS } from './toolbox';

/* what an SVG drawing asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
/* the props the template is drawn with */
export type SvgShown = Shown<SvgBox> & { together?: Together; groups: readonly ToolboxGroup[] };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups, whose
   entries it draws */
export const viewWith = ({
  SvgDrawing,
  toolboxGroups,
}: {
  SvgDrawing: (props: SvgShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<SvgBox>({
      text: true,
      View: given =>
        h(SvgDrawing, {
          ...given,
          groups,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      onto: 'the drawing',
      ways: WAYS,
      offers: groups,
      search: 'Search shapes',
      /* an entry that is double-clicked or dropped: where it was dropped, else in the middle of the page */
      add: (box, { entry, at, picked, item }) => {
        if (entry === 'image') {
          /* its file is chosen first, by the drawing that shows */
          setTimeout(() => {
            asksPicture.get(item.id)?.(at);
          });
          return picked;
        }
        if (!drawsNew(entry)) {
          return picked;
        }
        try {
          const root = readOf(box.text).document.root;
          const view = viewOf(present(root, 'the drawing'));
          const place = at ? fromPlane(view, at) : middleOf(view);
          const { shape, look } = shapeAt(entry, place, view);
          const done = addedShape(box.text, shape, look);
          box.text = done.text;
          return pickedOf(done.keys);
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      selection: {
        all: doc => topKeys(readOf(doc.text).document),
        remove: (box, elements) => {
          box.text = without(box.text, elements);
        },
        several: severalOf,
      },
      sheet: sheetOf,
    });
  });
/* what has a person choose a picture for a drawing that shows, by its item: the place on its page, or its middle */
const asksPicture = new Map<string, (at?: Point) => void>();
/* the elements that lie on the drawing itself */
const topKeys = (document: SvgDocument): string[] =>
  document.root?.children.filter(one => one.drawn).map(one => one.key) ?? [];

/* ---- the page ------------------------------------------------------------------------------------------------------- */

/* how large a drawing is shown before it is zoomed, by its larger side: an icon large enough to work on, and a plan small
   enough to have in sight */
const LEAST = 640;
const MOST = 2400;
/* The size of the page an SVG drawing is shown on, from its view box, and how much the view box is scaled for it. */
export function pageOf(view: Box): { width: number; height: number; k: number } {
  const side = Math.max(view.width, view.height);
  const k = Math.min(MOST, Math.max(LEAST, side)) / side;
  return { width: view.width * k, height: view.height * k, k };
}
const fromPlane = (view: Box, at: Point): Point => {
  const { k } = pageOf(view);
  return { x: view.x + at.x / k, y: view.y + at.y / k };
};

/* what the page is drawn on, kept in this browser for all drawings */
const GROUND = 'document-svg.ground';
const GROUNDS = ['white', 'dark', 'checkered'] as const;
type Ground = (typeof GROUNDS)[number];

/* the kind of what was copied, for the clipboard the tools share */
const COPIED_OF = 'svg';
/* the largest picture that is put in a file, in bytes: it is written in its text */
const LARGEST = 4 * 1024 * 1024;

/* what is dragged: some elements by a matrix on the drawing, one by a matrix in its own units, or a point of a path */
type Live =
  | { readonly keys: readonly string[]; readonly m: Matrix; readonly within: boolean }
  | { readonly key: string; readonly segments: readonly Segment[] };
/* what is typed in: a text of the drawing, or a new one at a place */
interface Typing {
  readonly key?: string;
  readonly at: Point;
  readonly text: string;
}

function swallowClick(): void {
  const swallow = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => {
    removeEventListener('click', swallow, true);
  }, 0);
}

/* no more boxes than this are laid over a drawing for what a frame selects */
const MOST_BOXES = 3000;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/* a command as a menu writes it, each word with a capital but the small ones */
const titled = (label: string): string => label.replace(/\b[a-z]/g, letter => letter.toUpperCase());
/* what takes a place of a drawing to its page */
const toPageMatrix = (view: Box, k: number): Matrix => ({ a: k, b: 0, c: 0, d: k, e: -view.x * k, f: -view.y * k });
/* the handles of a frame, each with its place on the page */
const pageHandles = ({ box, matrix }: Placed, toPage: (at: Point) => Point): Array<{ handle: Handle; at: Point }> =>
  handlesOf(box).map(handle => ({ handle, at: toPage(onto(matrix, handleAt(box, handle))) }));
/* a picture of a file, as an address that holds its bytes, with its size */
async function pictureOf(file: File): Promise<{ address: string; width: number; height: number }> {
  if (file.size > LARGEST) {
    throw new Error(`${file.name} is larger than 4 MB, which is too much to keep in a drawing. Make it smaller first.`);
  }
  const address = await new Promise<string>((done, refused) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      done(typeof reader.result === 'string' ? reader.result : '');
    });
    reader.addEventListener('error', () => {
      refused(new Error(`${file.name} could not be read.`));
    });
    reader.readAsDataURL(file);
  });
  const picture = new Image();
  picture.src = address;
  try {
    await picture.decode();
  } catch {
    throw new Error(`${file.name} is no picture that can be shown.`);
  }
  return { address, width: picture.naturalWidth || 300, height: picture.naturalHeight || 150 };
}

/* what SvgDrawing is drawn with (useSvgDrawing) */
export type DrawnSvgDrawing =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      fault: string;
    }
  | {
      stop: 2;
      page: { width: number; height: number; k: number };
      ground: Ground;
      plane: RefObject<HTMLDivElement | null>;
      paper: RefObject<HTMLDivElement | null>;
      empty: boolean;
      boxes: Array<{ key: string; box: Box; band: boolean }>;
      corners: Point[] | undefined;
      handles: Array<{ handle: Handle; at: Point }>;
      turn: { from: Point; at: Point } | undefined;
      path:
        | {
            d: string;
            transform: string;
            points: Array<{
              place: Point;
              from: Point | undefined;
              marked: boolean;
              segment: number;
              part: 'to' | 'c1' | 'c2' | 'c';
              at: Point;
              of?: Point;
            }>;
          }
        | undefined;
      drawing: { d: string; transform: string } | undefined;
      starts: Point | undefined;
      typing: { text: string; place: Point; size: number } | null;
      group: { name: string; box: Box | undefined } | undefined;
      dragging: boolean;
      cursor: string | undefined;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      band: (elements: readonly string[], adds: boolean) => void;
      unpick: () => void;
      canBand: boolean;
      shared: Presence | null;
      others: readonly Collaborator[];
      held: HeldSelect;
      keys: KeyScope;
      menu: (event: MouseEvent) => void;
      press: (event: PointerEvent) => void;
      pressHandle: (handle: Handle) => (event: PointerEvent) => void;
      pressTurn: (event: PointerEvent) => void;
      pressPoint: (one: PathPoint) => (event: PointerEvent) => void;
      takePoint: (segment: number) => void;
      doubled: (event: MouseEvent) => void;
      typed: (value: string) => void;
      leave: () => void;
      stopTyping: () => void;
      pointed: (event: PointerEvent) => void;
      away: () => void;
      looked: () => void;
      unfollow: (event: PointerEvent) => void;
      follow: (id: string | null) => void;
      pageBox: (key: string) => Box | undefined;
    };

/** What SvgDrawing shows and what its events do, worked out before it is drawn. */
export function useSvgDrawing(shown: SvgShown): DrawnSvgDrawing {
  const { host, item, doc, picked, pick, locked, change, way, choose, together, groups } = shown;
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  const plane = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const paper = useRef<Paper | null>(null);
  /* what is selected as it was drawn last, which a change that is still being kept looks at */
  const chosen = useRef('');
  chosen.current = picked;
  /* the group that is worked in, which a double click goes into */
  const [scope, enter] = useState('');
  const [live, drag] = useState<Live | null>(null);
  const [sketch, draw] = useState<{ d: string } | null>(null);
  const [anchors, place] = useState<readonly Anchor[]>([]);
  const [pointer, point] = useState<Point | null>(null);
  const [typing, type] = useState<Typing | null>(null);
  const [marked, mark] = useState<{ key: string; segment: number } | null>(null);
  /* what can be done to what is selected, as it was drawn last */
  const latest = useRef<() => MenuEntry[]>(() => []);
  /* counted up once the browser drew the drawing, so that what lies over it is placed by where things are */
  const [, measuredAgain] = useState(0);
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: live !== null || sketch !== null || anchors.length > 0,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });

  const read = doc ? readOf(doc.text) : null;
  const document = read?.document;
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, line, element }) => ({
        severity,
        message: `${message} (line ${line})`,
        ...(element === undefined
          ? {}
          : {
              select: () => {
                pick(element);
              },
            }),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  useEffect(() => {
    if (shared) {
      together?.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);

  /* the drawing is drawn before what lies over it is measured; what is dragged is shown where it would go */
  const text = doc?.text ?? '';
  useLayoutEffect(() => {
    if (!sheet.current || !read?.tree || !document?.root) {
      paper.current = null;
      return;
    }
    if (paper.current?.host !== sheet.current) {
      paper.current = new Paper(sheet.current);
    }
    const drawn = paper.current;
    drawn.draw(read.tree, viewOf(document.root), live !== null);
    if (live && 'keys' in live) {
      for (const node of topmost(document, live.keys)) {
        const outside = matrixIn(document, node.parent);
        const own = ownMatrix(document, node) ?? IDENTITY;
        const back = inverse(outside) ?? IDENTITY;
        const to = live.within ? times(own, live.m) : times(times(times(back, live.m), outside), own);
        drawn.show(node.key, { transform: writeTransform(to, 8) });
      }
    } else if (live) {
      const node = document.byKey.get(live.key);
      const points = live.segments.filter(one => one.type !== 'Z').map(one => `${one.to.x},${one.to.y}`);
      const [from, to] = [live.segments[0]?.to, live.segments[1]?.to];
      if (node?.local === 'line' && from && to) {
        drawn.show(live.key, { x1: `${from.x}`, y1: `${from.y}`, x2: `${to.x}`, y2: `${to.y}` });
      } else {
        drawn.show(live.key, { d: writeSegments(live.segments, 8), points: points.join(' ') });
      }
    }
    measuredBy(text, key => drawn.placed(key));
    measuredAgain(count => count + 1);
  }, [text, live, scope]);
  /* a font that arrives later moves the texts */
  useEffect(() => {
    let gone = false;
    void globalThis.document.fonts?.ready.then(() => {
      if (!gone) {
        measuredAgain(count => count + 1);
      }
    });
    return () => {
      gone = true;
    };
  }, [item.id]);
  useEffect(
    () => () => {
      asksPicture.delete(item.id);
    },
    [item.id],
  );
  /* what is being drawn is let go where another way is chosen, before a press can start anew: later than that it would
     take the first place of a path away again */
  useLayoutEffect(() => {
    place([]);
    draw(null);
    mark(null);
  }, [way, item.id]);

  if (!doc || !read) {
    host.shell.edits.takes(() => ({}));
    return { stop: 0 as const };
  }
  if (!document?.root || document.fault || !read.tree) {
    host.shell.edits.takes(() => ({}));
    return { stop: 1 as const, fault: findings[0]?.message ?? '' };
  }

  const root = document.root;
  const view = viewOf(root);
  const page = pageOf(view);
  const zoom = (): number => Number(plane.current?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
  const toPage = (at: Point): Point => ({ x: (at.x - view.x) * page.k, y: (at.y - view.y) * page.k });
  const onPage = (event: { clientX: number; clientY: number }): Point =>
    onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
  const placeOf = (event: { clientX: number; clientY: number }): Point => fromPlane(view, onPage(event));
  const inScope = document.byKey.get(scope);
  const parent: SvgNode = inScope && isGroup(inScope) ? inScope : root;
  const ids = selecting.ids.filter(key => document.byKey.get(key)?.parent);
  const nodes = ids.flatMap(key => document.byKey.get(key) ?? []);
  const only = nodes.length === 1 ? nodes[0] : undefined;
  const mode = locked ? SELECT : (way ?? SELECT);
  const no = locked ? 'The drawing cannot be changed.' : null;

  const focusHere = (): void => {
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
  };
  /* changes the drawing by an operation on its text, as one step of Undo, and selects what it answers */
  const run = (operation: (text: string) => string | Edited, keep: string = picked): Promise<void> => {
    if (locked) {
      return Promise.resolve();
    }
    /* a command of a menu leaves the focus with the page, and the keys go on with what it changed */
    if (window.document.activeElement === window.document.body) {
      focusHere();
    }
    let keys: string | undefined;
    const before = chosen.current;
    return change(
      box => {
        const done = operation(box.text);
        if (typeof done === 'string') {
          box.text = done;
        } else {
          box.text = done.text;
          keys = pickedOf(done.keys);
        }
      },
      /* who selected something else in the meantime keeps that */
      () => (chosen.current === before ? (keys ?? keep) : chosen.current),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
  const add = (shape: NewShape, look: Readonly<Record<string, string>>): void => {
    void run(now => addedShape(now, shape, look, parent.key));
    choose?.(SELECT);
  };

  /* ---- what is under the pointer, and what is selected ---- */

  /* the element a place of the window shows: the one that the group worked in holds, and the innermost where deep */
  const hit = (event: { clientX: number; clientY: number }): { key: string; inside: boolean } | undefined => {
    const found = paper.current?.at(event.clientX, event.clientY) ?? [];
    const holds = (by: SvgNode): string | undefined =>
      found.find(key => document.byKey.get(key)?.parent === by) ?? undefined;
    const inside = holds(parent);
    if (inside !== undefined) {
      return { key: inside, inside: true };
    }
    const outside = holds(root);
    return outside === undefined ? undefined : { key: outside, inside: false };
  };
  const leaves = (): void => {
    enter('');
  };
  const placedOf = (node: SvgNode): Placed | undefined => {
    const found = paper.current?.placed(node.key);
    if (found) {
      return found;
    }
    const box = boxNow(document, node);
    return box && { box, matrix: IDENTITY };
  };
  const selectedBox = boxOf(
    nodes.flatMap(node => {
      const placed = placedOf(node);
      return placed ? [boxOnto(placed.matrix, placed.box)] : [];
    }),
  );
  /* a background, which covers all of the page, lies there as empty ground does: a frame is drawn from it, and it is
     moved only once a click selected it */
  const isGround = (node: SvgNode | undefined): boolean => {
    const box = node?.parent === root ? boxNow(document, node) : undefined;
    const slip = Math.max(view.width, view.height) / 200;
    return (
      !!box &&
      box.x <= view.x + slip &&
      box.y <= view.y + slip &&
      box.x + box.width >= view.x + view.width - slip &&
      box.y + box.height >= view.y + view.height - slip
    );
  };
  /* the background is selected once the press on it was a click; a frame drawn from it selects what is on it */
  const pickGround = (key: string, press: PointerEvent): void => {
    window.addEventListener(
      'pointerup',
      event => {
        if (still(event.clientX - press.clientX, event.clientY - press.clientY)) {
          pick(key);
        }
      },
      { once: true },
    );
  };
  const isInside = (box: Box | undefined, at: Point): boolean =>
    !!box && at.x >= box.x && at.y >= box.y && at.x <= box.x + box.width && at.y <= box.y + box.height;

  /* a drag of some elements, or a click on one */
  const moving = (event: PointerEvent, keys: readonly string[], clicked: () => void): void => {
    const holder = present(plane.current, 'plane.current');
    const z = zoom();
    let m: Matrix | null = null;
    take(event);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (locked || (!m && still(dx, dy))) {
          return;
        }
        /* with Shift held only across or only down */
        const [x, y] = now.shiftKey ? (Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]) : [dx, dy];
        m = moved(x / z / page.k, y / z / page.k);
        drag({ keys, m, within: false });
      },
      up: () => {
        held.ended();
        const by = m;
        if (!by) {
          drag(null);
          clicked();
          return;
        }
        swallowClick();
        void run(now => transformed(now, each(keys, by)), pickedOf(keys)).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  const pressSelect = (event: PointerEvent): void => {
    const under = hit(event);
    const found = under && !ids.includes(under.key) && isGround(document.byKey.get(under.key)) ? undefined : under;
    if (under && !found && !addsToSelection(event)) {
      pickGround(under.key, event);
    }
    if (!found) {
      if (ids.length && !addsToSelection(event) && isInside(selectedBox, placeOf(event)) && nodes.every(isThin)) {
        moving(event, ids, () => {
          pick('');
        });
        return;
      }
      if (scope) {
        leaves();
      }
      return;
    }
    if (!found.inside) {
      leaves();
    }
    if (addsToSelection(event)) {
      take(event);
      pick(pickedOf(toggled(found.inside ? ids : [], found.key)));
      swallowClick();
      return;
    }
    const among = ids.includes(found.key);
    if (!among) {
      pick(found.key);
    }
    moving(event, among ? ids : [found.key], () => {
      if (ids.length !== 1 || !among) {
        pick(found.key);
      }
    });
  };
  /* what has no fill is taken hold of anywhere within its frame once it is selected */
  const isThin = (node: SvgNode): boolean =>
    isGroup(node) || node.local === 'text' || node.local === 'use' || valueOf(document, node, 'fill') === 'none';

  /* ---- drawing something new ---- */

  const slack = 1.5 / page.k;
  const pressDraw = (event: PointerEvent, to: string): void => {
    const holder = present(plane.current, 'plane.current');
    const from = placeOf(event);
    take(event);
    if (to === 'text') {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          type({ at: from, text: '' });
          choose?.(SELECT);
        },
      });
      return;
    }
    if (to === 'image') {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          addPicture(from);
          choose?.(SELECT);
        },
      });
      return;
    }
    const places: Point[] = [from];
    let went = false;
    const look = lookOf(to, view);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (!went && still(dx, dy)) {
          return;
        }
        went = true;
        if (to === 'freehand') {
          places.push(placeOf(now));
        } else {
          places[1] = placeOf(now);
        }
        const drawn = dragged(to, places, now.shiftKey, 0);
        draw(drawn ? { d: outline(drawn.shape) } : null);
      },
      up: now => {
        draw(null);
        const drawn = went ? dragged(to, places, now.shiftKey, slack) : undefined;
        if (drawn) {
          swallowClick();
          add(drawn.shape, { ...look, ...drawn.look });
          if (to === 'freehand') {
            /* a pencil goes on drawing */
            choose?.('freehand');
          }
        } else if (!went) {
          const put = shapeAt(to, from, view);
          add(put.shape, put.look);
        }
      },
      cancel: () => {
        draw(null);
      },
    });
  };
  /* a path is drawn place by place; a drag from a place curves it */
  const finish = (closes: boolean, all = anchors): void => {
    place([]);
    point(null);
    /* a double click puts two places on each other */
    const kept = all.filter((one, i) => {
      const next = all[i + 1];
      return !next || Math.hypot(next.at.x - one.at.x, next.at.y - one.at.y) > slack;
    });
    if (kept.length < 2) {
      return;
    }
    const look = lookOf('path', view);
    add({ what: 'path', segments: pathThrough(kept, closes) }, closes ? { ...look, fill: '#93c5fd' } : look);
  };
  const pressPath = (event: PointerEvent): void => {
    const holder = present(plane.current, 'plane.current');
    const at = placeOf(event);
    take(event);
    const [first] = anchors;
    if (first && anchors.length > 1 && Math.hypot(first.at.x - at.x, first.at.y - at.y) * page.k * zoom() < 9) {
      follow(event, holder, {
        move: () => undefined,
        up: () => {
          finish(true);
        },
      });
      return;
    }
    const before = anchors;
    let now: readonly Anchor[] = [...before, { at }];
    place(now);
    follow(event, holder, {
      move: (dx, dy, moves) => {
        if (still(dx, dy)) {
          return;
        }
        now = [...before, { at, pull: placeOf(moves) }];
        place(now);
      },
      up: () => undefined,
      cancel: () => {
        place(before);
      },
    });
  };
  /* a picture of a file of the person, put in the drawing itself, so that the drawing is one file */
  const addPicture = (at: Point): void => {
    const input = globalThis.document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/gif,image/webp,image/avif,image/svg+xml';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (file) {
        void pictureOf(file).then(
          ({ address, width, height }) => {
            /* no larger than half the drawing */
            const k = Math.min(1 / page.k, view.width / 2 / width, view.height / 2 / height);
            const n = (value: number): string => said(value, 3);
            const markup = `<image id="${newSvgId()}" x="${n(at.x - (width * k) / 2)}" y="${n(at.y - (height * k) / 2)}" width="${n(width * k)}" height="${n(height * k)}" href="${escaped(address)}"/>`;
            void run(now => added(now, [markup], parent.key));
          },
          (error: unknown) => {
            host.problems.failed(item, saidOf(error));
          },
        );
      }
    });
    input.click();
  };
  asksPicture.set(item.id, at => {
    addPicture(at ? fromPlane(view, at) : middleOf(view));
  });

  /* ---- the points of a path ---- */

  const pathNode = only && (mode === POINTS || only.local === 'line') && !locked ? only : undefined;
  const written = pathNode && pathOf(pathNode);
  const segments = live && 'key' in live && pathNode?.key === live.key ? live.segments : written;
  const pathMatrix = pathNode ? matrixOf(document, pathNode) : IDENTITY;
  const points = segments ? pointsOf(segments) : [];
  const changePath = (operation: (segments: readonly Segment[]) => Segment[]): void => {
    if (pathNode) {
      const key = pathNode.key;
      void run(now => {
        const node = readOf(now).document.byKey.get(key);
        const path = node && pathOf(node);
        if (!path) {
          throw new Error('The path is no longer there.');
        }
        return setPath(now, key, operation(path));
      });
    }
  };
  const pressPoint =
    (one: PathPoint) =>
    (event: PointerEvent): void => {
      const back = inverse(pathMatrix);
      if (event.button || !pathNode || !written || !back) {
        return;
      }
      take(event);
      event.stopPropagation();
      focusHere();
      mark({ key: pathNode.key, segment: one.segment });
      const { key } = pathNode;
      let now: Segment[] | null = null;
      follow(event, event.currentTarget as unknown as HTMLElement, {
        move: (dx, dy, moves) => {
          if (!now && still(dx, dy, 2)) {
            return;
          }
          now = withPoint(written, one.segment, one.part, onto(back, placeOf(moves)));
          drag({ key, segments: now });
        },
        up: () => {
          const to = now;
          if (!to) {
            return;
          }
          swallowClick();
          void run(before => setPath(before, key, to)).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  const takePoint = (segment: number): void => {
    mark(null);
    changePath(path => withoutPoint(path, segment));
  };
  /* a point more on the outline, in the segment that passes nearest to a place */
  const addPoint = (at: Point): void => {
    const back = inverse(pathMatrix);
    if (written && back) {
      const { segment, t } = nearest(written, onto(back, at));
      changePath(path => withPointAdded(path, segment, t));
    }
  };

  /* ---- the frame of what is selected ---- */

  const placed = only ? placedOf(only) : undefined;
  const single = only && placed && ownMatrix(document, only) ? placed : undefined;
  const shownFrame = single
    ? frameOf(single.box, single.matrix)
    : selectedBox && nodes.length
      ? frameOf(selectedBox, IDENTITY)
      : undefined;
  const corners = shownFrame?.map(toPage);
  const handles = !locked && corners && !pathNode && (live === null || 'keys' in live);
  const resized = single ? single.box : selectedBox;
  const pressHandle =
    (handle: Handle) =>
    (event: PointerEvent): void => {
      const back = single ? inverse(single.matrix) : IDENTITY;
      if (event.button || !resized || !back) {
        return;
      }
      take(event);
      event.stopPropagation();
      const within = !!single;
      /* a text and a picture keep their proportions, unless Shift says otherwise */
      const keeps = nodes.every(node => ['text', 'image', 'use'].includes(node.local));
      let m: Matrix | null = null;
      follow(event, event.currentTarget as unknown as HTMLElement, {
        move: (dx, dy, now) => {
          if (!m && still(dx, dy, 2)) {
            return;
          }
          m = resizing(resized, handle, onto(back, placeOf(now)), now.shiftKey !== keeps, now.altKey);
          drag({ keys: ids, m, within });
        },
        up: () => {
          const by = m;
          if (!by) {
            return;
          }
          swallowClick();
          void run(now => transformed(now, each(ids, by), { within })).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  const pressTurn = (event: PointerEvent): void => {
    if (event.button || !resized) {
      return;
    }
    take(event);
    event.stopPropagation();
    const about = single ? onto(single.matrix, middleOf(single.box)) : middleOf(resized);
    const from = placeOf(event);
    const already = single ? angleOf(single.matrix) : 0;
    let m: Matrix | null = null;
    follow(event, event.currentTarget as unknown as HTMLElement, {
      move: (dx, dy, now) => {
        if (!m && still(dx, dy, 2)) {
          return;
        }
        m = turned(turning(about, from, placeOf(now), now.shiftKey, already), about);
        drag({ keys: ids, m, within: false });
      },
      up: () => {
        const by = m;
        if (!by) {
          return;
        }
        swallowClick();
        void run(now => transformed(now, each(ids, by))).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };

  /* ---- the pointer on the page ---- */

  const press = (event: PointerEvent): void => {
    if (event.button || typing) {
      return;
    }
    if (mode === 'path') {
      pressPath(event);
    } else if (drawsNew(mode)) {
      pressDraw(event, mode);
    } else if (mode === POINTS && anchors.length === 0) {
      mark(null);
      pressSelect(event);
    } else {
      pressSelect(event);
    }
    if (locked) {
      return;
    }
    focusHere();
  };
  const typeIn = (node: SvgNode): void => {
    const box = boxNow(document, node);
    if (box && !locked) {
      type({ key: node.key, at: { x: box.x, y: box.y }, text: linesOf(node).join('\n') });
    }
  };
  const doubled = (event: MouseEvent): void => {
    if (mode === 'path') {
      finish(false);
      return;
    }
    if (drawsNew(mode)) {
      return;
    }
    const found = hit(event);
    const node = found && document.byKey.get(found.key);
    if (!node) {
      return;
    }
    if (mode === POINTS && pathNode?.key === node.key) {
      addPoint(placeOf(event));
    } else if (isGroup(node)) {
      /* into the group, with what was clicked in it selected */
      enter(node.key);
      const inside = paper.current
        ?.at(event.clientX, event.clientY)
        .find(key => document.byKey.get(key)?.parent === node);
      pick(inside ?? '');
    } else if (node.local === 'text') {
      typeIn(node);
    } else if (pathOf(node)) {
      choose?.(POINTS);
      pick(node.key);
    }
  };
  const pointed = (event: PointerEvent): void => {
    if (mode === 'path' && anchors.length) {
      point(placeOf(event));
    }
    if (shared) {
      together?.report({ pointer: onPage(event) });
    }
  };
  /* what was typed is written once its field is left; an empty text is taken away */
  const typed = (value: string): void => {
    const was = typing;
    type(null);
    if (!was || value === was.text) {
      return;
    }
    const { key, at } = was;
    if (key === undefined) {
      if (value.trim()) {
        const size = textSizeOf(view);
        /* its first line starts where was clicked */
        add({ what: 'text', at: { x: at.x, y: at.y + size * 0.35 }, text: value, size }, lookOf('text', view));
      }
      return;
    }
    void (value.trim() ? run(now => setText(now, key, value)) : run(now => without(now, [key]), ''));
  };

  /* ---- the commands ---- */

  /* the commands of the Edit menu, for what is selected as it is drawn now */
  host.shell.edits.takes(() => edits());
  const order =
    (to: Ordering): (() => void) =>
    () =>
      void run(now => ordered(now, ids, to));
  function edits(): Edits {
    const selected = (does: () => void): (() => void) | string => no ?? (ids.length ? does : 'Nothing is selected');
    const copy = (): void => {
      host.shell.clipboard.set({ of: COPIED_OF, from: item.id, lines: [JSON.stringify(copied(text, ids))] });
    };
    const was = host.shell.clipboard.get(COPIED_OF);
    const step = Math.max(view.width, view.height) / 40;
    const all = parentKeys();
    return {
      cut: selected(() => {
        copy();
        void run(now => without(now, ids), '');
      }),
      copy: ids.length ? copy : 'Nothing is selected',
      paste:
        no ??
        (was?.lines[0]
          ? () => {
              const copy = JSON.parse(present(was.lines[0], 'was.lines[0]')) as CopiedSvg;
              const times = (was.into === item.id ? (was.times ?? 0) : 0) + (was.from === item.id ? 1 : 0);
              void run(now => pasted(now, copy, { x: step * times, y: step * times }, parent.key)).then(() => {
                host.shell.clipboard.set({
                  ...was,
                  into: item.id,
                  times: (was.into === item.id ? (was.times ?? 0) : 0) + 1,
                });
              });
            }
          : 'Nothing was copied from a drawing'),
      duplicate: selected(() => void run(now => duplicated(now, ids, { x: step, y: step }))),
      selectAll: all.length
        ? () => {
            choose?.(SELECT);
            pick(pickedOf(all));
          }
        : 'The drawing holds nothing',
      toFront: selected(order('front')),
      forward: selected(order('forward')),
      backward: selected(order('backward')),
      toBack: selected(order('back')),
      remove: selected(() => {
        if (marked && pathNode?.key === marked.key) {
          takePoint(marked.segment);
        } else {
          void run(now => without(now, ids), '');
        }
      }),
    };
  }
  function parentKeys(): string[] {
    return parent.children.filter(one => one.drawn).map(one => one.key);
  }
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const flip = (across: boolean): void => {
    if (selectedBox) {
      const m = across ? scaled(-1, 1, middleOf(selectedBox)) : scaled(1, -1, middleOf(selectedBox));
      void run(now => transformed(now, each(ids, m)));
    }
  };
  const turnBy = (degrees: number): void => {
    if (selectedBox) {
      const m = turned(degrees, middleOf(selectedBox));
      void run(now => transformed(now, each(ids, m)));
    }
  };
  /* what can be done to what is selected, for its context menu and its keys */
  const actions = (): MenuEntry[] => {
    const same = nodes.every(node => node.parent === nodes[0]?.parent);
    const boxes = boxesOf(document, ids);
    const link = only && !only.key.startsWith('@') ? host.links.entry(item, only.key, no) : null;
    const shapes = nodes.length > 0 && nodes.every(node => isShape(node) && node.local !== 'path');
    return [
      ...(only && isGroup(only)
        ? [
            {
              label: 'Open Group',
              icon: 'unfold',
              shortcut: KEYS.open,
              action: () => {
                enter(only.key);
                pick('');
              },
            },
          ]
        : []),
      ...(only?.local === 'text'
        ? [
            {
              label: 'Edit Text',
              icon: 'text-label',
              shortcut: KEYS.rename,
              disabled: no,
              action: () => {
                typeIn(only);
              },
            },
          ]
        : []),
      ...(only && pathOf(only) && mode !== POINTS
        ? [
            {
              label: 'Edit Points',
              icon: 'line-angled',
              disabled: no,
              action: () => {
                choose?.(POINTS);
                pick(only.key);
              },
            },
          ]
        : []),
      ...(shapes
        ? [
            {
              label: 'Convert to Path',
              icon: 'line-curve',
              disabled: no,
              action: () => void run(now => toPath(now, ids)),
            },
          ]
        : []),
      ...(link ? [link] : []),
      '-',
      ...host.shell.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...(nodes.length > 1
        ? [
            {
              label: 'Group',
              icon: 'folder',
              disabled: no ?? (same ? null : 'Only elements that are in the same group are put together in a group.'),
              action: () => void run(now => grouped(now, ids)),
            },
          ]
        : []),
      ...(only && ['g', 'a'].includes(only.local)
        ? [
            {
              label: 'Ungroup',
              icon: 'unfold',
              disabled: no,
              action: () => void run(now => ungrouped(now, only.key)),
            },
          ]
        : []),
      {
        label: 'Align',
        icon: 'move',
        disabled: no,
        submenu: lineUps(boxes)
          .filter(one => nodes.length >= one.least)
          .map(one => ({ label: titled(one.label), action: () => void run(one.run) })),
      },
      {
        label: 'Flip and Turn',
        icon: 'polarity',
        disabled: no,
        submenu: [
          {
            label: 'Flip Left to Right',
            icon: 'polarity',
            action: () => {
              flip(true);
            },
          },
          {
            label: 'Flip Top to Bottom',
            icon: 'polarity',
            action: () => {
              flip(false);
            },
          },
          {
            label: 'Turn a Quarter Right',
            icon: 'redo',
            action: () => {
              turnBy(90);
            },
          },
          {
            label: 'Turn a Quarter Left',
            icon: 'undo',
            action: () => {
              turnBy(-90);
            },
          },
        ],
      },
      '-',
      ...host.shell.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...host.shell.edits.entries(['remove']),
      ...offered(),
    ];
  };
  /* what can be done to a point of a path */
  const pointActions = (segment: number): MenuEntry[] => {
    const one = written?.[segment];
    return [
      ...(one && segment && one.type !== 'M'
        ? [
            {
              label: one.type === 'L' ? 'Curve to Here' : 'Straight Line to Here',
              icon: one.type === 'L' ? 'line-curve' : 'line-straight',
              disabled: no,
              action: () => {
                changePath(path => withCurve(path, segment, one.type === 'L'));
              },
            },
            {
              label: 'Add Point Before',
              icon: 'plus',
              disabled: no,
              action: () => {
                changePath(path => withPointAdded(path, segment));
              },
            },
          ]
        : []),
      {
        label: 'Delete Point',
        icon: 'trash',
        shortcut: KEYS.remove,
        disabled: no,
        action: () => {
          takePoint(segment);
        },
      },
    ];
  };
  const ground = ((): Ground => {
    const kept = host.shell.looked(GROUND);
    return GROUNDS.find(one => one === kept) ?? 'white';
  })();
  /* what can be done on the page beside what is on it */
  const everything = (at?: Point): MenuEntry[] => [
    ...(scope
      ? [
          {
            label: 'Leave Group',
            icon: 'up',
            action: () => {
              pick(scope);
              leaves();
            },
          },
          '-' as const,
        ]
      : []),
    ...host.shell.edits.entries(['paste', 'selectAll']),
    {
      label: 'Add Picture',
      icon: 'plus',
      disabled: no,
      action: () => {
        addPicture(at ?? middleOf(view));
      },
    },
    '-',
    {
      label: 'Fit Page to Drawing',
      icon: 'target',
      disabled: no ?? (topKeys(document).length ? null : 'There is nothing drawn to fit the page to.'),
      action: () => {
        const around = boxOf([...boxesOf(document, topKeys(document)).values()]);
        void run(now => fitted(now, around, Math.max(view.width, view.height) / 50));
      },
    },
    {
      label: 'Page Size',
      icon: 'edit',
      action: () => {
        pick(root.key);
      },
    },
    {
      label: 'Background',
      icon: 'palette',
      submenu: GROUNDS.map(one => ({
        label: titled(one),
        ...(one === ground ? { icon: 'check' } : {}),
        action: () => {
          host.shell.look(GROUND, one);
          host.shell.redraw();
        },
      })),
    },
    ...offered(),
  ];
  const menu = (event: MouseEvent): void => {
    if (anchors.length) {
      finish(false);
      return;
    }
    const pointAt = (event.target as Element).closest('[data-point]')?.getAttribute('data-point');
    if (pointAt) {
      const segment = Number(pointAt);
      if (pathNode) {
        mark({ key: pathNode.key, segment });
      }
      host.shell.menu(pointActions(segment), event.clientX, event.clientY);
      return;
    }
    const found = hit(event);
    const at = placeOf(event);
    if (!found && !isInside(selectedBox, at)) {
      host.shell.menu(everything(at), event.clientX, event.clientY);
      return;
    }
    if (found && !ids.includes(found.key)) {
      if (!found.inside) {
        leaves();
      }
      pick(found.key);
      /* the menu is of what is selected once it is drawn */
      requestAnimationFrame(() => {
        host.shell.menu(latest.current(), event.clientX, event.clientY);
      });
      return;
    }
    host.shell.menu(actions(), event.clientX, event.clientY);
  };
  latest.current = actions;

  const keys: KeyScope = {
    commands: () => (marked && pathNode ? pointActions(marked.segment) : ids.length ? actions() : []),
    keys: event => {
      if (typing) {
        return false;
      }
      if (anchors.length && (event.key === 'Enter' || event.key === 'Escape')) {
        if (event.key === 'Enter') {
          finish(false);
        } else {
          place([]);
        }
        return true;
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape') {
        if (mode !== SELECT) {
          choose?.(SELECT);
          return true;
        }
        if (!ids.length && scope) {
          pick(scope);
          leaves();
          return true;
        }
        if (ids.length && scope) {
          pick('');
          return true;
        }
        return selecting.key(event);
      }
      const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      if (arrow && ids.length && !locked) {
        event.preventDefault();
        /* a pixel of the page, or ten */
        const far = (event.shiftKey ? 10 : 1) / Math.max(1, page.k);
        void run(now => transformed(now, each(ids, moved(arrow[0] * far, arrow[1] * far))));
        return true;
      }
      return false;
    },
  };

  /* the box of what lies on the drawing, on the page: what a frame selects by, and what a link and another see */
  const pageBox = (key: string): Box | undefined => {
    const node = document.byKey.get(key);
    const box = node && boxNow(document, node);
    return box && { ...toPage(box), width: box.width * page.k, height: box.height * page.k };
  };
  const isBanded = (node: SvgNode | undefined): boolean => node?.parent === parent && !isGround(node);
  const boxes = [...new Set([...parentKeys(), ...ids])].slice(0, MOST_BOXES).flatMap(key => {
    const box = pageBox(key);
    return box ? [{ key, box, band: isBanded(document.byKey.get(key)) }] : [];
  });
  const path = segments
    ? {
        d: writeSegments(segments, 6),
        transform: writeTransform(times(toPageMatrix(view, page.k), pathMatrix), 8),
        points: points.map(one => ({
          ...one,
          place: toPage(onto(pathMatrix, one.at)),
          from: one.of ? toPage(onto(pathMatrix, one.of)) : undefined,
          marked: marked?.key === pathNode?.key && marked?.segment === one.segment,
        })),
      }
    : undefined;
  const drawing = anchors.length
    ? writeSegments(pathThrough(pointer ? [...anchors, { at: pointer }] : anchors, false), 6)
    : sketch?.d;
  const typedNode = typing?.key === undefined ? undefined : document.byKey.get(typing.key);
  const letters = typedNode ? (lengthOf(valueOf(document, typedNode, 'font-size')) ?? 16) : textSizeOf(view);
  const inner = typedNode ? matrixOf(document, typedNode) : IDENTITY;

  return {
    stop: 2 as const,
    page,
    ground,
    plane,
    paper: sheet,
    empty: !topKeys(document).length,
    boxes,
    corners,
    handles: handles && resized ? pageHandles(single ?? { box: resized, matrix: IDENTITY }, toPage) : [],
    turn: handles && corners ? turnHandle(corners, 26) : undefined,
    path,
    drawing:
      drawing === undefined ? undefined : { d: drawing, transform: writeTransform(toPageMatrix(view, page.k), 8) },
    starts: anchors.length > 1 && anchors[0] ? toPage(anchors[0].at) : undefined,
    typing: typing && {
      text: typing.text,
      place:
        typing.key === undefined
          ? { ...toPage(typing.at), y: toPage(typing.at).y - letters * page.k * 0.6 }
          : toPage(typing.at),
      size: letters * page.k * Math.sqrt(Math.abs(inner.a * inner.d - inner.b * inner.c)),
    },
    group: inScope && isGroup(inScope) ? { name: nameOf(inScope), box: pageBox(inScope.key) } : undefined,
    dragging: live !== null,
    cursor: mode === SELECT || mode === POINTS ? undefined : 'crosshair',
    selecting,
    band: (elements: readonly string[], adds: boolean) => {
      held.ended();
      pick(pickedOf(adds ? joined(ids, elements) : elements));
    },
    unpick: () => {
      pick('');
    },
    canBand: !locked && !drawsNew(mode),
    shared,
    others: shared?.others ?? [],
    held,
    keys,
    menu,
    press,
    pressHandle,
    pressTurn,
    pressPoint,
    takePoint,
    doubled,
    typed,
    leave: () => {
      pick(scope);
      leaves();
    },
    stopTyping: () => {
      type(null);
    },
    pointed,
    away: () => {
      if (shared) {
        together?.report({ pointer: null });
      }
    },
    looked: () => {
      if (shared) {
        requestAnimationFrame(() => {
          const surface = plane.current?.closest<HTMLElement>('.surf');
          const at = surface && sightOf(surface);
          if (at) {
            together?.report({ view: at });
          }
        });
      }
    },
    /* a page that moves its surface itself follows no one */
    unfollow: (event: PointerEvent) => {
      if (shared?.following && !(event.target as Element).closest('.co-row')) {
        together?.follow(null);
      }
    },
    follow: (id: string | null) => together?.follow(id),
    pageBox,
  };
}
