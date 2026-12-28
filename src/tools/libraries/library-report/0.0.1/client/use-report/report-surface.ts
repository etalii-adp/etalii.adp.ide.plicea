/* The sheet of a report: what lies where, selecting and moving it, and adding an item. */
import {
  type Named,
  type Point,
  SELECT,
  addsToSelection,
  follow,
  onPlane,
  pickedOf,
  still,
  take,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';
import { K, NEAR, type ReportShown, isIn, sheetRoom, showsScene, snapped, swallowClick } from '../opened';
import { changesOf } from '../changes';
import type { Box, Item } from '../../format/report';
import { type Scene, joinedBox, movable, placeIn } from '../scene';
import { IMAGE, drawsNew } from '../toolbox';
import { type NewKind, composed, mainSectionOf } from '../../format/compose';
import { chooseFile, pictureOf } from '../files';
import { saidOf } from '../properties';
import type { ReportState } from './report-state';
import type { Edited } from '../../format/format';

/** What the other parts of the page take from here. */
export interface ReportSurfaceParts {
  readonly only: Item | undefined;
  readonly selectedBox: Box | undefined;
  readonly zoom: () => number;
  readonly run: (operation: (text: string, named: Named) => string | Edited, keep?: string) => Promise<void>;
  readonly spotOf: (key: string, near?: Point) => Box | undefined;
  readonly placeOf: (event: { clientX: number; clientY: number }) => Point;
  readonly topmostAt: (at: Point) => string | undefined;
  readonly going: string;
  readonly ids: string[];
  readonly no: 'The report cannot be changed.' | null;
  readonly items: Item[];
  readonly addAt: (what: string, box: Partial<Box> & Point) => void;
  readonly hit: (at: Point) => string | undefined;
  readonly movedBy: (now: string, keys: readonly string[], dx: number, dy: number) => string;
  readonly chainOf: (key: string) => string[];
  readonly spots: ReadonlyArray<{ readonly key: string; readonly box: Box }>;
  readonly press: (event: PointerEvent) => void;
}

/* what it is handed */
interface ReportSurfacePartsGiven {
  readonly scene: Scene;
}

/** The sheet of a report: what lies where, selecting and moving it, and adding an item. */
export function makeReportSurface(
  { scene }: ReportSurfacePartsGiven,
  shown: ReportShown,
  {
    locked,
    way,
    selecting,
    report,
    plane,
    chosen,
    drag,
    held,
    format,
    mode,
    pick,
    choose,
    host,
    item,
    typing,
    tell,
  }: ReportState,
): ReportSurfaceParts {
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
  const run = changesOf(shown, chosen, focusHere);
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
        void run((now, named) => movedBy(now, named.all(movers), went.dx, went.dy), pickedOf(movers)).finally(() => {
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
  showsScene(item.id, { scene, asksPicture });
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
  return {
    only,
    selectedBox,
    zoom,
    run,
    spotOf,
    placeOf,
    topmostAt,
    going,
    ids,
    no,
    items,
    addAt,
    hit,
    movedBy,
    chainOf,
    spots,
    press,
  };
}
