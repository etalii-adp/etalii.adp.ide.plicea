/* Designer: a report, whatever format it is kept in (Peter, 2026-12-26). It shows as its pages with the data in them
   (Preview), or as its sections with each item once (Design), and is worked on alike in both:

   - with Select a click selects an item, a second click a cell of a table or what lies in a rectangle, Shift or Ctrl
     adds, a frame selects what it touches, and a drag moves what is selected, snapping to what is around it; the
     handles resize it, and a double click on a text types in it;
   - the other entries of the Toolbox put something new on the report, by a drag or a click: a text, a table, a picture,
     a shape, or any kind of chart, which shows the data of the report at once;
   - the Edit menu copies, pastes and orders, the context menu changes the kind of a chart, adds columns, groups and
     lines up, and the Properties say and set the rest (properties.ts);
   - the view Table is the data of the report as a grid (data.ts).

   Every change is made in the text of the file by the splices of its format, as one step of Undo, so everything it is
   not about stays as another program wrote it, and people who share a report change it together as text (spec 102).
   What is wrong in the file, and what of it cannot be worked out, is listed in the Problems. */
import { h, type RefObject, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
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
  type Point,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
} from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';
import { kindSaid } from '../chart/kinds';
import { asKind, composed, dataOf, mainSectionOf, putAt, type NewKind } from '../model/compose';
import { titled, type Edited, type Files, type Ordering, type ReportFormat } from '../model/format';
import { topOf, type Box, type Item } from '../model/report';
import { chooseFile, pictureOf, useFiles } from './files';
import {
  columnOf,
  lineUps,
  REPORT,
  saidOf,
  SECTION,
  severalOf,
  sheetOf,
  withColumn,
  type ReportBox,
} from './properties';
import { joinedBox, movable, placeIn, readOf, sceneOf, type Mode, type Scene, type Sheet } from './scene';
import { chartIn, drawsNew, IMAGE, WAYS } from './toolbox';

/* what a report asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
export type ReportShown = Shown<ReportBox> & {
  together?: Together;
  groups: readonly ToolboxGroup[];
  format: ReportFormat;
};

/** How much larger than its points a page is drawn. */
export const K = 96 / 72;
/* the kind of what was copied, for the clipboard the tools share */
const copiedOf = (format: ReportFormat): string => format.kind;
/* how a person looks at a report, kept in this browser */
const modeName = (id: string): string => `report.mode.${id}`;
const modeOf = (host: Shown<ReportBox>['host'], id: string): Mode =>
  host.shell.looked(modeName(id)) === 'design' ? 'design' : 'preview';

/* the reports that show, by their items: what a double click in the Toolbox or a drop finds its place by */
const showing = new Map<string, { scene: Scene; asksPicture: (at?: Box & { section: string }) => void }>();

/* the designer of a format, drawn with the components of its template (opened.tsx) */
export const designerWith =
  ({
    ReportPage,
    toolboxGroups,
  }: {
    ReportPage: (props: ReportShown) => VNode;
    toolboxGroups: (format: ReportFormat) => readonly ToolboxGroup[];
  }) =>
  (format: ReportFormat, empty: () => string): Tool =>
    toolBy(host => {
      const groups = toolboxGroups(format);
      return host.shell.editor<ReportBox>({
        text: true,
        View: given =>
          h(ReportPage, {
            ...given,
            format,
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
        empty: () => ({ text: empty() }),
        onto: 'the report',
        ways: WAYS,
        offers: groups,
        search: 'Search charts and items',
        /* an entry that is double-clicked or dropped: where it was dropped, else below what is there */
        add: (box, { entry, at, picked, item }) => {
          const shown = showing.get(item.id);
          const place = at && shown ? placeIn(shown.scene, { x: at.x / K, y: at.y / K }) : undefined;
          if (entry === IMAGE) {
            setTimeout(() => {
              shown?.asksPicture(place && { ...place, width: 120, height: 90 });
            });
            return picked;
          }
          if (!drawsNew(entry)) {
            return picked;
          }
          try {
            const section = place?.section ?? mainSectionOf(readOf(format, box.text));
            const done = composed(format, box.text, section, entry as NewKind, place);
            box.text = done.text;
            return pickedOf(done.keys);
          } catch (error) {
            host.problems.failed(item, saidOf(error));
            return picked;
          }
        },
        selection: {
          all: doc => topOf(readOf(format, doc.text)).map(one => one.key),
          remove: (box, elements) => {
            box.text = removed(format, box.text, elements);
          },
          several: (doc, elements, sheets) => severalOf(format, doc, elements, sheets),
        },
        sheet: (doc, element, sheets) => sheetOf(format, doc, element, sheets),
      });
    });
/** Takes items off a report; of a cell of a table its column goes, and what no column holds is emptied. */
export function removed(format: ReportFormat, text: string, keys: readonly string[]): string {
  let now = text;
  const cells = new Map<string, Set<number>>();
  const { items } = format.read(text);
  for (const key of keys) {
    const item = items.get(key);
    const table = item?.fixed ? items.get(item.within ?? '') : undefined;
    const at = item && table?.table ? columnOf(table, item) : undefined;
    if (table && at !== undefined) {
      cells.set(table.key, (cells.get(table.key) ?? new Set()).add(at));
    } else if (item?.fixed && item.kind === 'text') {
      now = format.write.set(now, [key], { text: format.expressions.text('') }).text;
    }
  }
  for (const [key, columns] of cells) {
    const all = items.get(key)?.table?.columns ?? [];
    const left = all.filter((_, at) => !columns.has(at));
    now = left.length ? format.write.table(now, key, { columns: left }) : format.write.remove(now, [key]);
  }
  const whole = keys.filter(key => items.has(key) && !items.get(key)?.fixed);
  return whole.length ? format.write.remove(now, whole) : now;
}

/* what is dragged: some items by so much, or one box to another; where they snapped to shows as lines */
type Live =
  | {
      readonly does: 'moves';
      readonly keys: readonly string[];
      readonly dx: number;
      readonly dy: number;
      readonly guides: readonly Guide[];
    }
  | { readonly does: 'resizes'; readonly key: string; readonly from: Box; readonly box: Box }
  | { readonly does: 'draws'; readonly box: Box }
  | { readonly does: 'section'; readonly key: string; readonly by: number };
interface Guide {
  readonly x?: number;
  readonly y?: number;
}
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const handlePoint = (box: Box, handle: Handle): Point => ({
  x: box.x + box.width * (handle.includes('w') ? 0 : handle.includes('e') ? 1 : 0.5),
  y: box.y + box.height * (handle.includes('n') ? 0 : handle.includes('s') ? 1 : 0.5),
});
/** A box dragged by one of its handles, no smaller than nothing. */
export function resized(box: Box, handle: Handle, dx: number, dy: number, keeps: boolean): Box {
  const [west, north] = [handle.includes('w'), handle.includes('n')];
  let width = Math.max(4, box.width + (west ? -dx : handle.includes('e') ? dx : 0));
  let height = Math.max(box.height ? 4 : 0, box.height + (north ? -dy : handle.includes('s') ? dy : 0));
  if (keeps && box.height && handle.length === 2) {
    const by = Math.max(width / box.width, height / box.height);
    [width, height] = [box.width * by, box.height * by];
  }
  return {
    x: west ? box.x + box.width - width : box.x,
    y: north ? box.y + box.height - height : box.y,
    width,
    height,
  };
}
const NEAR = 4;
/** How far a box goes so that a side or its middle lies in line with those of others, with the lines it lies on. */
export function snapped(box: Box, others: readonly Box[], near: number): { dx: number; dy: number; guides: Guide[] } {
  const lines = (from: number, size: number): number[] => [from, from + size / 2, from + size];
  const nearest = (own: readonly number[], to: readonly number[]): { by: number; at: number } | undefined =>
    own
      .flatMap(one => to.map(at => ({ by: at - one, at })))
      .filter(one => Math.abs(one.by) <= near)
      .sort((a, b) => Math.abs(a.by) - Math.abs(b.by))[0];
  const across = nearest(
    lines(box.x, box.width),
    others.flatMap(one => lines(one.x, one.width)),
  );
  const down = nearest(
    lines(box.y, box.height),
    others.flatMap(one => lines(one.y, one.height)),
  );
  return {
    dx: across?.by ?? 0,
    dy: down?.by ?? 0,
    guides: [...(across ? [{ x: across.at }] : []), ...(down ? [{ y: down.at }] : [])],
  };
}
const isIn = (box: Box, at: Point, slack = 0): boolean =>
  at.x >= box.x - slack &&
  at.y >= box.y - slack &&
  at.x <= box.x + box.width + slack &&
  at.y <= box.y + box.height + slack;
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const capital = (label: string): string => label.replace(/\b[a-z]/g, letter => letter.toUpperCase());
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
/* the addresses of the pictures of a project by their paths; undefined while one is on its way */
function usePictures(
  shown: ReportShown,
  sources: readonly string[],
): (source: string | undefined) => string | undefined {
  const { host, item } = shown;
  const [found, keep] = useState<Readonly<Record<string, string | undefined>>>({});
  const names = sources.filter(one => !one.startsWith('data:')).join('\n');
  useEffect(() => {
    let gone = false;
    for (const source of names.split('\n').filter(Boolean)) {
      void host.shell
        .picture(item, source)
        .catch(() => undefined)
        .then(address => {
          if (!gone) {
            keep(was => ({ ...was, [source]: address }));
          }
        });
    }
    return () => {
      gone = true;
    };
  }, [item.id, names]);
  return source => (source?.startsWith('data:') ? source : source === undefined ? undefined : found[source]);
}

/* what a report that shows is drawn with (useReport), in pixels of the page at its own size */
export interface DrawnReport {
  stop: 2;
  fault?: undefined;
  mode: Mode;
  looks: (to: Mode) => void;
  scene: Scene;
  marks: Scene['marks'];
  pictureFor: (source: string | undefined) => string | undefined;
  plane: RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  shift: Point | undefined;
  isMoving: (key: string) => boolean;
  guides: Guide[];
  boxes: Array<{ id: string; key: string; box: Box }>;
  frames: Box[];
  box: Box | undefined;
  handles: Array<Point & { handle: Handle }>;
  drawing: Box | undefined;
  edge: { readonly key: string; readonly by: number } | undefined;
  pressEdge: (sheet: Sheet) => (event: PointerEvent) => void;
  pickSection: (section: string) => void;
  pickedSection: string | undefined;
  pageSetup: () => void;
  typing: { key: string; text: string; box: Box; size: number } | null;
  typed: (value: string) => void;
  stopTyping: () => void;
  tip: { text: string; x: number; y: number } | null;
  empty: boolean;
  dragging: boolean;
  cursor: string | undefined;
  canBand: boolean;
  band: (elements: readonly string[], adds: boolean) => void;
  unpick: () => void;
  selecting: ReturnType<typeof selectingOf>;
  shared: Presence | null;
  others: Presence['others'];
  boxFor: (key: string) => Box | undefined;
  held: ReturnType<typeof useHeldSelect>;
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  press: (event: PointerEvent) => void;
  pressHandle: (handle: Handle) => (event: PointerEvent) => void;
  doubled: (event: MouseEvent) => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  looked: () => void;
  unfollow: (event: PointerEvent) => void;
  follow: (id: string | null) => void;
}

/** What the report shows and what its events do, worked out before it is drawn: nothing while the document is on its
    way, and only what is wrong where the file cannot be read. */
export function useReport(shown: ReportShown): { stop: 0 } | { stop: 1; fault: string } | DrawnReport {
  const { host, item, doc, picked, pick, locked, change, way, choose, together, groups, format } = shown;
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
  const [mode, setMode] = useState<Mode>(() => modeOf(host, item.id));
  const [live, drag] = useState<Live | null>(null);
  const [typing, type] = useState<{ key: string; text: string; box: Box } | null>(null);
  const [tip, tell] = useState<{ text: string; x: number; y: number } | null>(null);
  const latest = useRef<() => MenuEntry[]>(() => []);
  const chosen = useRef('');
  chosen.current = picked;
  const looks = (to: Mode): void => {
    host.shell.look(modeName(item.id), to === 'preview' ? null : to);
    setMode(to);
  };
  const held = useHeldSelect(() => ({
    way: way ?? SELECT,
    locked,
    busy: live !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  const text = doc?.text ?? '';
  const report = readOf(format, text);
  const files: Files = useFiles(host, item, report.fault ? [] : format.files(report));
  let failure: string | undefined;
  let scene: Scene | undefined;
  try {
    scene = doc && !report.fault ? sceneOf(format, text, mode, files) : undefined;
  } catch (error) {
    failure = saidOf(error);
  }
  const pictureFor = usePictures(shown, [...new Set(scene?.marks.flatMap(one => one.source ?? []) ?? [])]);

  const findings = [
    ...report.findings,
    ...(report.fault ? [report.fault] : []),
    ...(scene?.problems ?? []).map(one => ({
      severity: 'error' as const,
      message: `${report.items.get(one.item)?.name ?? one.item}: ${one.message}`,
      line: report.items.get(one.item)?.line ?? 1,
      item: one.item,
    })),
    ...(failure === undefined ? [] : [{ severity: 'error' as const, message: failure, line: 1, item: undefined }]),
  ];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(({ severity, message, line, item: of }) => ({
        severity,
        message: `${message} (line ${line})`,
        ...(of === undefined
          ? {}
          : {
              select: () => {
                pick(of);
              },
            }),
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
      showing.delete(item.id);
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
  useLayoutEffect(() => {
    drag(null);
  }, [way, item.id, mode]);
  const marks = useMemo(() => scene?.marks ?? [], [scene]);

  if (!doc) {
    host.shell.edits.takes(() => ({}));
    return { stop: 0 };
  }
  if (!scene) {
    host.shell.edits.takes(() => ({}));
    return { stop: 1, fault: report.fault?.message ?? failure ?? '' };
  }
  const { spots, sheets } = scene;
  const no = locked ? 'The report cannot be changed.' : null;
  const going = locked ? SELECT : (way ?? SELECT);
  const ids = selecting.ids.filter(key => report.items.has(key));
  const items = ids.flatMap(key => report.items.get(key) ?? []);
  const only = items.length === 1 ? items[0] : undefined;
  const zoom = (): number => Number(plane.current?.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
  const placeOf = (event: { clientX: number; clientY: number }): Point => {
    const at = onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY });
    return { x: at.x / K, y: at.y / K };
  };
  const focusHere = (): void => {
    plane.current?.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
  };
  /* changes the report by an operation on its text, as one step of Undo, and selects what it answers */
  const run = (operation: (text: string) => string | Edited, keep: string = picked): Promise<void> => {
    if (locked) {
      return Promise.resolve();
    }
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
      () => (chosen.current === before ? (keys ?? keep) : chosen.current),
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };

  /* ---- what is under the pointer, and what is selected ---- */

  const spotsAt = (at: Point): string[] =>
    [...spots]
      .reverse()
      .filter(({ box }) => isIn(box, at, box.height < 3 || box.width < 3 ? 3 : 0))
      .map(one => one.key);
  /* what holds something, from the outside in, itself last */
  const chainOf = (key: string): string[] => {
    const chain: string[] = [];
    for (
      let up: Item | undefined = report.items.get(key);
      up;
      up = up.within === undefined ? undefined : report.items.get(up.within)
    ) {
      chain.unshift(up.key);
    }
    return chain;
  };
  /* the item a press is on: the outermost that lies there, or one further in where what holds it is chosen already */
  const hit = (at: Point): string | undefined => {
    const inner = topmostAt(at);
    if (inner === undefined) {
      return undefined;
    }
    const chain = chainOf(inner);
    const deepest = chain.reduce(
      (last, key, at) => (ids.includes(key) || ids.some(one => report.items.get(one)?.within === key) ? at : last),
      -1,
    );
    return chain[Math.min(deepest + 1, chain.length - 1)];
  };
  /* what is drawn last there: a table is under its cells */
  const topmostAt = (at: Point): string | undefined =>
    spotsAt(at).find(key => report.items.get(key)?.kind !== 'table') ?? spotsAt(at)[0];
  const spotOf = (key: string, near?: Point): Box | undefined => {
    const own = spots.filter(one => one.key === key).map(one => one.box);
    return (near && own.find(box => isIn(box, near, 3))) ?? own[0];
  };
  const selectedBox = ids.reduce<Box | undefined>((all, key) => {
    const own = spotOf(key);
    return own ? joinedBox(all, own) : all;
  }, undefined);

  /* moves what is selected, or clicks on it */
  const moving = (event: PointerEvent, keys: readonly string[], clicked: () => void): void => {
    const holder = present(plane.current, 'plane.current');
    const z = zoom();
    const movers = [...new Set(keys.map(key => movable(report, key)))];
    const around = movers.reduce<Box | undefined>((all, key) => {
      const own = spotOf(key);
      return own ? joinedBox(all, own) : all;
    }, undefined);
    const others = spots
      .filter(({ key }) => !movers.includes(key) && report.items.get(key)?.within === undefined)
      .map(one => one.box)
      .concat(sheets.map(sheet => sheetRoom(sheet, scene)));
    let by: { dx: number; dy: number } | null = null;
    take(event);
    follow(event, holder, {
      move: (px, py, now) => {
        if (locked || (!by && still(px, py))) {
          return;
        }
        const [dx, dy] = [
          (now.shiftKey && Math.abs(px) < Math.abs(py) ? 0 : px) / z / K,
          (now.shiftKey && Math.abs(py) < Math.abs(px) ? 0 : py) / z / K,
        ];
        const to =
          around && !now.altKey
            ? snapped({ ...around, x: around.x + dx, y: around.y + dy }, others, NEAR / z)
            : { dx: 0, dy: 0, guides: [] };
        by = { dx: dx + to.dx, dy: dy + to.dy };
        drag({ does: 'moves', keys: movers, ...by, guides: to.guides });
      },
      up: () => {
        held.ended();
        const went = by;
        if (!went) {
          drag(null);
          clicked();
          return;
        }
        swallowClick();
        void run(now => movedBy(now, movers, went.dx, went.dy), pickedOf(movers)).finally(() => {
          drag(null);
        });
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  /* items moved by so much, into the section their top comes to lie in where the sections show */
  const movedBy = (now: string, keys: readonly string[], dx: number, dy: number): string => {
    const { items: all } = format.read(now);
    return format.write.place(
      now,
      new Map(
        keys.flatMap(key => {
          const one = all.get(key);
          if (!one || one.fixed) {
            return [];
          }
          const from = mode === 'design' ? sheets.find(sheet => sheet.section === one.section) : undefined;
          const top =
            from && placeIn(scene, { x: 0, y: from.origin.y + one.box.y + dy + Math.min(4, one.box.height / 2) });
          const into =
            !one.within && from && top && top.section !== one.section
              ? sheets.find(sheet => sheet.section === top.section)
              : undefined;
          const y = one.box.y + dy + (into && from ? from.origin.y - into.origin.y : 0);
          return [
            [
              key,
              {
                box: { ...one.box, x: Math.max(0, one.box.x + dx), y: Math.max(0, y) },
                section: into?.section ?? one.section,
              },
            ] as const,
          ];
        }),
      ),
    );
  };
  const pressSelect = (event: PointerEvent): void => {
    const at = placeOf(event);
    const inside =
      selectedBox && isIn(selectedBox, at) ? ids.find(key => isIn(spotOf(key, at) ?? selectedBox, at)) : undefined;
    const key = hit(at);
    if (key === undefined) {
      return;
    }
    if (addsToSelection(event)) {
      take(event);
      pick(pickedOf(toggled(ids, key)));
      swallowClick();
      return;
    }
    /* what is selected is dragged by any part of it; a click on it goes a step further in */
    if (inside !== undefined) {
      moving(event, ids, () => {
        pick(key);
      });
      return;
    }
    pick(key);
    moving(event, [key], () => undefined);
  };

  /* ---- something new ---- */

  const addAt = (what: string, box: Partial<Box> & Point): void => {
    const place = placeIn(scene, box);
    if (!place) {
      return;
    }
    const at = { ...box, ...place };
    if (what === IMAGE) {
      asksPicture({ width: 120, height: 90, ...at });
    } else {
      void run(now => composed(format, now, place.section, what as NewKind, at));
    }
    choose?.(SELECT);
  };
  const asksPicture = (at?: Box & { section: string }): void => {
    void chooseFile('image/png,image/jpeg,image/gif,image/bmp').then(async file => {
      if (!file) {
        return;
      }
      try {
        const source = await pictureOf(file);
        await run(now => composed(format, now, at?.section ?? mainSectionOf(format.read(now)), { source }, at));
      } catch (error) {
        host.problems.failed(item, saidOf(error));
      }
    });
  };
  showing.set(item.id, { scene, asksPicture });
  const pressDraw = (event: PointerEvent, what: string): void => {
    const holder = present(plane.current, 'plane.current');
    const from = placeOf(event);
    let box: Box | undefined;
    take(event);
    follow(event, holder, {
      move: (dx, dy, now) => {
        if (!box && still(dx, dy)) {
          return;
        }
        const to = placeOf(now);
        box = {
          x: Math.min(from.x, to.x),
          y: Math.min(from.y, to.y),
          width: Math.max(4, Math.abs(to.x - from.x)),
          height: what === 'line' ? 0 : Math.max(4, Math.abs(to.y - from.y)),
        };
        drag({ does: 'draws', box });
      },
      up: () => {
        drag(null);
        if (box) {
          swallowClick();
        }
        addAt(what, box ?? from);
      },
      cancel: () => {
        drag(null);
      },
    });
  };
  const press = (event: PointerEvent): void => {
    if (event.button !== 0 || typing) {
      return;
    }
    tell(null);
    if (drawsNew(going)) {
      pressDraw(event, going);
    } else {
      pressSelect(event);
    }
  };
  const pressHandle =
    (handle: Handle) =>
    (event: PointerEvent): void => {
      if (event.button !== 0 || !only || !selectedBox || locked) {
        return;
      }
      const holder = present(plane.current, 'plane.current');
      const z = zoom();
      const from = selectedBox;
      let to: Box | null = null;
      /* the press is the handle's alone: it does not move what lies under it as well */
      event.stopPropagation();
      take(event);
      follow(event, holder, {
        move: (dx, dy, now) => {
          to = resized(from, handle, dx / z / K, dy / z / K, now.shiftKey);
          drag({ does: 'resizes', key: only.key, from, box: to });
        },
        up: () => {
          held.ended();
          const box = to;
          if (!box) {
            drag(null);
            return;
          }
          swallowClick();
          /* what grew on the page is as much higher than it is designed as it was */
          const { box: own } = only;
          const next = {
            x: Math.max(0, own.x + box.x - from.x),
            y: Math.max(0, own.y + box.y - from.y),
            width: own.width + box.width - from.width,
            height: Math.max(own.height ? 4 : 0, own.height + box.height - from.height),
          };
          void run(now => putAt(format, now, new Map([[only.key, next]]))).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };
  /* the lower edge of a section, which makes it higher or lower */
  const pressEdge =
    (sheet: Sheet) =>
    (event: PointerEvent): void => {
      const { section } = sheet;
      if (event.button !== 0 || locked || section === undefined) {
        return;
      }
      const z = zoom();
      let by = 0;
      event.stopPropagation();
      take(event);
      follow(event, present(plane.current, 'plane.current'), {
        move: (_, dy) => {
          by = Math.max(4 - sheet.box.height, dy / z / K);
          drag({ does: 'section', key: section, by });
        },
        up: () => {
          if (still(0, by * z * K)) {
            drag(null);
            return;
          }
          swallowClick();
          void run(now => format.write.section(now, section, sheet.box.height + by)).finally(() => {
            drag(null);
          });
        },
        cancel: () => {
          drag(null);
        },
      });
    };

  /* ---- texts ---- */

  const typeIn = (key: string, near?: Point): void => {
    const one = report.items.get(key);
    const box = spotOf(key, near);
    if (!locked && one?.kind === 'text' && box) {
      pick(key);
      type({ key, text: one.text ?? '', box });
    }
  };
  const doubled = (event: MouseEvent): void => {
    const at = placeOf(event);
    const key = topmostAt(at);
    if (key !== undefined && going === SELECT) {
      if (report.items.get(key)?.kind === 'text') {
        typeIn(key, at);
      } else {
        pick(key);
      }
    }
  };
  const typed = (value: string): void => {
    const was = typing;
    type(null);
    if (!was || value === was.text) {
      return;
    }
    void run(now => {
      const wrong = format.expressions.wrong(value);
      if (wrong) {
        throw new Error(`"${value}" is not understood: ${wrong}`);
      }
      return format.write.set(now, [was.key], { text: value });
    });
  };
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({
        pointer: onPlane(present(plane.current, 'plane.current'), { x: event.clientX, y: event.clientY }),
      });
    }
    const said = live
      ? undefined
      : (event.target instanceof Element ? event.target.closest('[data-tip]') : null)?.getAttribute('data-tip');
    if (said) {
      const at = placeOf(event);
      tell({ text: said, x: at.x * K, y: at.y * K });
    } else if (tip) {
      tell(null);
    }
  };

  /* ---- the commands ---- */

  host.shell.edits.takes(() => edits());
  const order =
    (to: Ordering): (() => void) =>
    () =>
      void run(now => format.write.order(now, ids, to));
  const copyable = [...new Set(ids.map(key => movable(report, key)))];
  function edits(): Edits {
    const selected = (does: () => void): (() => void) | string => no ?? (ids.length ? does : 'Nothing is selected');
    const copy = (): void => {
      host.shell.clipboard.set({ of: copiedOf(format), from: item.id, lines: format.write.copied(text, copyable) });
    };
    const was = host.shell.clipboard.get(copiedOf(format));
    const all = topOf(report).map(one => one.key);
    return {
      cut: selected(() => {
        copy();
        void run(now => format.write.remove(now, copyable), '');
      }),
      copy: ids.length ? copy : 'Nothing is selected',
      paste:
        no ??
        (was?.lines.length
          ? () => {
              const times = (was.into === item.id ? (was.times ?? 0) : 0) + (was.from === item.id ? 1 : 0);
              const section = only?.section ?? mainSectionOf(report);
              void run(now => format.write.pasted(now, section, was.lines, { x: 12 * times, y: 12 * times })).then(
                () => {
                  host.shell.clipboard.set({
                    ...was,
                    into: item.id,
                    times: (was.into === item.id ? (was.times ?? 0) : 0) + 1,
                  });
                },
              );
            }
          : 'Nothing was copied from a report of this kind'),
      duplicate: selected(
        () =>
          void run(now =>
            format.write.pasted(now, items[0]?.section ?? mainSectionOf(report), format.write.copied(now, copyable), {
              x: 12,
              y: 12,
            }),
          ),
      ),
      selectAll: all.length
        ? () => {
            choose?.(SELECT);
            pick(pickedOf(all));
          }
        : 'The report holds nothing',
      toFront: selected(order('front')),
      forward: selected(order('forward')),
      backward: selected(order('backward')),
      toBack: selected(order('back')),
      remove: selected(() => void run(now => removed(format, now, ids), '')),
    };
  }
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const chartEntries = (one: Item): MenuEntry[] => {
    const { chart } = one;
    if (!chart) {
      return [];
    }
    return groups.flatMap(({ title, entries }): MenuEntry[] => {
      const kinds = entries.flatMap(entry => chartIn(entry.id) ?? []);
      return kinds.length
        ? [
            {
              label: title,
              icon: 'chart',
              submenu: kinds.map(kind => ({
                label: kindSaid(kind).label,
                ...(kind === chart.kind ? { icon: 'check' } : {}),
                action: () => void run(now => format.write.chart(now, one.key, asKind(format, report, chart, kind))),
              })),
            },
          ]
        : [];
    });
  };
  const tableEntries = (one: Item): MenuEntry[] => {
    const holder = report.items.get(movable(report, one.key));
    const table = holder?.table;
    if (!holder || !table) {
      return [];
    }
    const fields = dataOf(report, table.data)?.fields ?? [];
    const at = one.fixed ? columnOf(holder, one) : undefined;
    return [
      {
        label: 'Add Column',
        icon: 'plus',
        disabled: no ?? (fields.length ? null : 'The data of the table has no fields.'),
        submenu: fields.map(field => ({
          label: titled(field.name),
          action: () =>
            void run(now => format.write.table(now, holder.key, { columns: withColumn(format, table, field) })),
        })),
      },
      ...(at === undefined || table.columns.length < 2
        ? []
        : [
            {
              label: 'Delete Column',
              icon: 'trash',
              disabled: no,
              action: () =>
                void run(
                  now => format.write.table(now, holder.key, { columns: table.columns.filter((_, i) => i !== at) }),
                  holder.key,
                ),
            },
          ]),
      {
        label: 'Group By',
        icon: 'folder',
        disabled: no,
        submenu: [
          {
            label: 'Nothing',
            ...(table.group ? {} : { icon: 'check' }),
            action: () =>
              void run(now => format.write.table(now, holder.key, { group: '', summary: false }), holder.key),
          },
          ...fields.map(field => ({
            label: titled(field.name),
            ...(format.expressions.split(table.group)?.field === field.name ? { icon: 'check' } : {}),
            action: () =>
              void run(
                now => format.write.table(now, holder.key, { group: format.expressions.field(field.name) }),
                holder.key,
              ),
          })),
        ],
      },
      ...(one.fixed
        ? [
            {
              label: 'Select Table',
              icon: 'table',
              action: () => {
                pick(holder.key);
              },
            },
          ]
        : []),
      '-',
    ];
  };
  const actions = (): MenuEntry[] => {
    const lines = lineUps(format, report, ids);
    const link = only && !only.fixed ? host.links.entry(item, only.key, no) : null;
    return [
      ...(only?.kind === 'text'
        ? [
            {
              label: 'Edit Text',
              icon: 'text-label',
              shortcut: KEYS.rename,
              disabled: no,
              action: () => {
                typeIn(only.key);
              },
            },
          ]
        : []),
      ...(only?.chart ? [{ label: 'Change Chart', icon: 'chart', disabled: no, submenu: chartEntries(only) }] : []),
      ...(only ? tableEntries(only) : []),
      ...(link ? [link] : []),
      '-',
      ...host.shell.edits.entries(['cut', 'copy', 'paste', 'duplicate']),
      '-',
      ...(lines.length
        ? [
            {
              label: 'Align',
              icon: 'move',
              disabled: no,
              submenu: lines.map(one => ({ label: capital(one.label), action: () => void run(one.run) })),
            },
          ]
        : []),
      ...host.shell.edits.entries(['toFront', 'forward', 'backward', 'toBack']),
      '-',
      ...host.shell.edits.entries(['remove']),
      ...offered(),
    ];
  };
  const everything = (at: Point): MenuEntry[] => [
    ...host.shell.edits.entries(['paste', 'selectAll']),
    '-',
    {
      label: 'Add',
      icon: 'plus',
      disabled: no,
      submenu: groups.map(({ title, entries }) => ({
        label: title,
        icon: 'chart',
        submenu: entries.map(entry => ({
          label: entry.label,
          action: () => {
            addAt(entry.id, at);
          },
        })),
      })),
    },
    '-',
    {
      label: 'Page Setup',
      icon: 'edit',
      action: () => {
        pick(REPORT);
      },
    },
    ...offered(),
  ];
  const menu = (event: MouseEvent): void => {
    const at = placeOf(event);
    const inside =
      selectedBox && isIn(selectedBox, at) ? ids.find(key => isIn(spotOf(key, at) ?? selectedBox, at)) : undefined;
    if (inside !== undefined) {
      host.shell.menu(actions(), event.clientX, event.clientY);
      return;
    }
    const key = hit(at);
    if (key === undefined) {
      host.shell.menu(everything(at), event.clientX, event.clientY);
      return;
    }
    pick(key);
    /* the menu is of what is selected once it is drawn */
    requestAnimationFrame(() => {
      host.shell.menu(latest.current(), event.clientX, event.clientY);
    });
  };
  latest.current = actions;

  const keys: KeyScope = {
    commands: () => (ids.length ? actions() : []),
    keys: event => {
      if (typing) {
        return false;
      }
      const to = locked ? undefined : wayOfKey(event, [...WAYS, ...groups]);
      if (to) {
        choose?.(to);
        return true;
      }
      if (event.key === 'Escape') {
        if (going !== SELECT) {
          choose?.(SELECT);
          return true;
        }
        /* a step out again: from a cell to its table */
        if (only?.within !== undefined) {
          pick(only.within);
          return true;
        }
        return selecting.key(event);
      }
      if (event.key === 'Enter' && only?.kind === 'text' && !locked) {
        event.preventDefault();
        typeIn(only.key);
        return true;
      }
      const arrow = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      if (arrow && ids.length && !locked) {
        event.preventDefault();
        const far = event.shiftKey ? 10 : 1;
        void run(now => movedBy(now, copyable, arrow[0] * far, arrow[1] * far));
        return true;
      }
      return false;
    },
  };

  const larger = (box: Box): Box => ({ x: box.x * K, y: box.y * K, width: box.width * K, height: box.height * K });
  const shift = live?.does === 'moves' ? live : undefined;
  const isMoving = (key: string): boolean => !!shift && chainOf(key).some(one => shift.keys.includes(one));
  const frame = (key: string): Box[] =>
    spots
      .filter(one => one.key === key)
      .map(one =>
        larger(shift && isMoving(key) ? { ...one.box, x: one.box.x + shift.dx, y: one.box.y + shift.dy } : one.box),
      );
  const box =
    live?.does === 'resizes'
      ? live.box
      : shift && selectedBox
        ? { ...selectedBox, x: selectedBox.x + shift.dx, y: selectedBox.y + shift.dy }
        : selectedBox;
  const canResize = only && !only.fixed && only.kind !== 'other' && !locked && going === SELECT && !typing && box;
  return {
    stop: 2,
    mode,
    looks,
    scene,
    marks,
    pictureFor,
    plane,
    width: scene.width * K,
    height: scene.height * K,
    shift: shift && { x: shift.dx * K, y: shift.dy * K },
    isMoving,
    guides: (shift?.guides ?? []).map(one => ({
      ...(one.x === undefined ? {} : { x: one.x * K }),
      ...(one.y === undefined ? {} : { y: one.y * K }),
    })),
    boxes: spots
      .filter(one => report.items.get(one.key)?.within === undefined)
      .map((one, i) => ({ id: `${one.key}.${i}`, key: one.key, box: larger(one.box) })),
    frames: ids.flatMap(frame).slice(0, 400),
    box: box && larger(box),
    handles: canResize
      ? HANDLES.filter(
          handle =>
            (only.box.height >= 1 || handle === 'e' || handle === 'w') &&
            (only.box.width >= 1 || handle === 'n' || handle === 's'),
        ).map(handle => {
          const at = handlePoint(larger(box), handle);
          return { handle, ...at };
        })
      : [],
    drawing: live?.does === 'draws' ? larger(live.box) : undefined,
    edge: live?.does === 'section' ? live : undefined,
    pressEdge,
    pickSection: section => {
      pick(SECTION + section);
    },
    pickedSection: picked.startsWith(SECTION) ? picked.slice(SECTION.length) : undefined,
    pageSetup: () => {
      pick(REPORT);
    },
    typing: typing && { ...typing, box: larger(typing.box), size: Math.max(11, 10 * K) },
    typed,
    stopTyping: () => {
      type(null);
    },
    tip,
    empty: report.items.size === 0,
    dragging: live !== null,
    cursor: going === SELECT ? undefined : 'crosshair',
    canBand: !locked && going === SELECT,
    band: (elements, adds) => {
      held.ended();
      const found = [...new Set(elements)];
      pick(pickedOf(adds ? joined(ids, found) : found));
    },
    unpick: () => {
      pick('');
    },
    selecting,
    shared,
    others: shared?.others ?? [],
    boxFor: key => frame(key)[0],
    held,
    keys,
    menu,
    press,
    pressHandle,
    doubled,
    pointed,
    away: () => {
      tell(null);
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
    unfollow: event => {
      if (shared?.following && !(event.target as Element).closest('.co-row')) {
        together?.follow(null);
      }
    },
    follow: id => {
      together?.follow(id);
    },
  };
}
/* where things go on a sheet: within its margins, which what is moved snaps to */
const sheetRoom = (sheet: Sheet, { report, mode }: Scene): Box => {
  const { page } = report;
  const top = mode === 'design' ? 0 : page.top;
  return {
    x: page.left,
    y: sheet.box.y + top,
    width: page.width - page.left - page.right,
    height: sheet.box.height - top - (mode === 'design' ? 0 : page.bottom),
  };
};
