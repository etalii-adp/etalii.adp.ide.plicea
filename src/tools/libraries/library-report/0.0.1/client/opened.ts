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
import {
  type Doing,
  type KeyScope,
  type MenuEntry,
  type Named,
  type Point,
  type Presence,
  type Shown,
  type Tool,
  type ToolboxGroup,
  pickedOf,
  type selectingOf,
  toolBy,
  type useHeldSelect,
} from '../../../../../core/client/portal/tool/kit';
import { type ReportBox, saidOf } from './properties';
import type { ReportFormat } from '../format/format';
import { type Mode, type Scene, type Sheet, placeIn, readOf } from './scene';
import { type Box, topOf } from '../format/report';
import { type RefObject, type VNode, h } from 'preact';
import { IMAGE, WAYS, drawsNew } from './toolbox';
import { type NewKind, composed, mainSectionOf } from '../format/compose';
import { columnOf, severalOf, sheetOf } from './sheet-of';
import { followItems, movedKey } from './follow';
import { useEffect, useState } from 'preact/hooks';
import { ignored } from '../../../../../core/log';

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
export const copiedOf = (format: ReportFormat): string => format.kind;
/* how a person looks at a report, kept in this browser */
export const modeName = (id: string): string => `report.mode.${id}`;
export const modeOf = (host: Shown<ReportBox>['host'], id: string): Mode =>
  host.shell.looked(modeName(id)) === 'design' ? 'design' : 'preview';

/* the reports that show, by their items: what a double click in the Toolbox or a drop finds its place by */
const showing = new Map<string, { scene: Scene; asksPicture: (at?: Box & { section: string }) => void }>();
/* says what the page of an item shows */
export const showsScene = (
  key: string,
  value: { scene: Scene; asksPicture: (at?: Box & { section: string }) => void },
): void => void showing.set(key, value);
/* the page of an item is gone */
export const showsNoScene = (key: string): boolean => showing.delete(key);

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
        follow: followItems(format),
        asks: true,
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
export type Live =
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
export interface Guide {
  readonly x?: number;
  readonly y?: number;
}
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
export const handlePoint = (box: Box, handle: Handle): Point => ({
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
export const NEAR = 4;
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
export const isIn = (box: Box, at: Point, slack = 0): boolean =>
  at.x >= box.x - slack &&
  at.y >= box.y - slack &&
  at.x <= box.x + box.width + slack &&
  at.y <= box.y + box.height + slack;
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const capital = (label: string): string => label.replace(/\b[a-z]/g, letter => letter.toUpperCase());
/* Keeps the click that ends a drag from choosing what is under it. */
export function swallowClick(): void {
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
export function usePictures(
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
        .catch(ignored('library-report/opened'))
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
/* where things go on a sheet: within its margins, which what is moved snaps to */
export const sheetRoom = (sheet: Sheet, { report, mode }: Scene): Box => {
  const { page } = report;
  const top = mode === 'design' ? 0 : page.top;
  return {
    x: page.left,
    y: sheet.box.y + top,
    width: page.width - page.left - page.right,
    height: sheet.box.height - top - (mode === 'design' ? 0 : page.bottom),
  };
};

/** What is dragged, by where that is now. */
export function movedLive(was: Live | null, at: Named['at']): Live | null {
  if (was?.does === 'moves') {
    const keys = was.keys.flatMap(key => at(key) ?? []);
    return keys.length ? { ...was, keys } : null;
  }
  return was?.does === 'resizes' ? movedKey(was, at) : was;
}
