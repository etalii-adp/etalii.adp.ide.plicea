/* Drawing atoms and bonds on a structural formula with the mouse. */
import { type Drawing, drawingOf, fromPlane, snapped } from '../structure/geometry';
import { type FormulaShown, movedBy, swallowClick } from '../opened';
import { type WayOf, wayOf } from '../toolbox';
import { changesOf } from '../structure/changes';
import type { Point } from '../../format/layout';
import {
  type MenuEntry,
  type Named,
  addsToSelection,
  follow,
  onPlane,
  pickedOf,
  still,
  take,
  thingAt,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';
import { atomsOfKeys } from '../../format/edit';
import { drawnFrom, usedOn } from '../operations';
import { targetNow } from '../follow';
import type { Read } from '../shared';
import type { FormulaState } from './formula-state';
import type { Structure } from '../../format/model';
import { moleculeKey, partsOf } from '../../format/edit/parts';

/** What the other parts of the page take from here. */
export interface FormulaGesturesParts {
  readonly run: (operation: (structure: Structure, named: Named) => unknown, keep?: string) => void;
  readonly chosen: WayOf;
  readonly no: 'The structural formula cannot be changed.' | null;
  readonly offered: () => MenuEntry[];
  readonly drawn: Drawing;
  readonly surfaceOf: () => HTMLElement | null;
  readonly pointOf: (event: { clientX: number; clientY: number }) => Point;
  readonly press: (key: string) => (event: PointerEvent) => void;
  readonly whole: (key: string) => void;
  readonly clicked: (event: PointerEvent) => void;
  readonly over: (key: string | null) => void;
}

/* what it is handed */
interface FormulaGesturesPartsGiven extends Pick<
  FormulaShown,
  'locked' | 'change' | 'host' | 'item' | 'picked' | 'pick'
> {
  readonly way: FormulaShown['way'];
  readonly doc: NonNullable<FormulaShown['doc']>;
  readonly together: FormulaShown['together'];
  readonly read: Read;
}

/** Drawing atoms and bonds on a structural formula with the mouse. */
export function makeFormulaGestures(
  { locked, way, change, host, item, picked, pick, doc, together, read }: FormulaGesturesPartsGiven,
  { findings, moving, plane, selecting, move, held, drawBand, hovered }: FormulaState,
): FormulaGesturesParts {
  const problems = new Map<string, string>();
  for (const finding of findings) {
    if (finding.element && !problems.has(finding.element)) {
      problems.set(finding.element, finding.message);
    }
  }
  const base = drawingOf(read.structure, problems);
  /* while atoms are dragged they are drawn where the pointer has them, in the frame of the plane as it was */
  const drawn: Drawing = moving
    ? {
        ...drawingOf(movedBy(read.structure, moving.keys, moving.dx / base.scale, -moving.dy / base.scale), problems),
        width: base.width,
        height: base.height,
        left: base.left,
        top: base.top,
      }
    : base;
  const chosen: WayOf = (!locked && wayOf(way)) || { what: 'select' };
  const no = locked ? 'The structural formula cannot be changed.' : null;
  const run = changesOf({ change, host, item, locked, picked });
  const surfaceOf = (): HTMLElement | null => plane.current;
  const pointOf = (event: { clientX: number; clientY: number }): Point =>
    onPlane(present(surfaceOf(), 'surfaceOf()'), { x: event.clientX, y: event.clientY });
  /* A press on an atom or a bond: with Select (or nothing to change) it selects and drags what is selected; with
     Erase it takes it away; with any other way a click uses the way on it, and from an atom a drag draws a bond. */
  const press =
    (key: string) =>
    (event: PointerEvent): void => {
      if (event.button || !surfaceOf()) {
        return;
      }
      take(event);
      const holder = event.currentTarget as HTMLElement;
      const ids = selecting.ids;
      if (addsToSelection(event)) {
        pick(pickedOf(toggled(ids, key)));
        return;
      }
      const isAtom = partsOf(key)?.what === 'atom';
      if (chosen.what === 'select' || chosen.what === 'erase' || !isAtom) {
        const among = ids.includes(key);
        const keys = among ? ids : [key];
        let went: [number, number] | null = null;
        const zoom = Number(holder.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
        follow(event, holder, {
          move: (dx, dy) => {
            if (locked || chosen.what !== 'select') {
              return;
            }
            if (!went && still(dx, dy)) {
              return;
            }
            went = [dx / zoom, dy / zoom];
            move({ keys, dx: went[0], dy: went[1] });
          },
          up: () => {
            move(null);
            held.ended();
            if (went) {
              swallowClick();
              const [dx, dy] = went;
              run((structure, named) => {
                for (const { atom } of atomsOfKeys(structure, named.all(keys))) {
                  atom.x += dx / base.scale;
                  atom.y -= dy / base.scale;
                }
              }, pickedOf(keys));
              return;
            }
            if (chosen.what === 'select' || locked) {
              if (ids.length !== 1 || !among) {
                pick(key);
              }
              return;
            }
            run((structure, named) =>
              usedOn(structure, chosen, targetNow(isAtom ? { atom: key } : { bond: key }, named)),
            );
          },
          cancel: () => {
            move(null);
          },
        });
        return;
      }
      const from = drawn.atomAt.get(key);
      if (!from) {
        return;
      }
      let target: { atom: string } | { at: Point } | null = null;
      follow(event, holder, {
        move: (dx, dy, now) => {
          if (!target && still(dx, dy)) {
            return;
          }
          const over = thingAt(present(surfaceOf(), 'surfaceOf()'), now.clientX, now.clientY, 'data-atom');
          const other = over && over !== key ? drawn.atomAt.get(over) : undefined;
          const to = other ? { x: other.x, y: other.y } : snapped(from, pointOf(now));
          target = other ? { atom: other.key } : { at: fromPlane(drawn, to) };
          drawBand({ from, to });
        },
        up: () => {
          drawBand(null);
          held.ended();
          const was = target;
          if (was) {
            swallowClick();
            run((structure, named) =>
              drawnFrom(structure, chosen, named.one(key), 'atom' in was ? { atom: named.one(was.atom) } : was),
            );
            return;
          }
          run((structure, named) => usedOn(structure, chosen, { atom: named.one(key) }));
        },
        cancel: () => {
          drawBand(null);
        },
      });
    };
  /* a double click on an atom or a bond selects its molecule */
  const whole = (key: string): void => {
    const parts = partsOf(key);
    if (parts && chosen.what === 'select') {
      pick(moleculeKey(parts.molecule));
    }
  };
  /* A click on the empty plane uses the way there. The press is taken from the surface, which would drag the plane
     along and keep the pointer, so the click is heard where the pointer is let go, if it hardly moved. */
  const clicked = (event: PointerEvent): void => {
    if (event.button !== 0 || locked || chosen.what === 'select' || chosen.what === 'erase') {
      return;
    }
    if ((event.target as Element).closest('[data-el]')) {
      return;
    }
    const surface = surfaceOf();
    if (!surface) {
      return;
    }
    take(event);
    let moved = false;
    follow(event, surface, {
      move: (dx, dy) => {
        if (!still(dx, dy)) {
          moved = true;
        }
      },
      up: up => {
        if (moved) {
          return;
        }
        const at = fromPlane(drawn, pointOf(up));
        run(structure => usedOn(structure, chosen, { at }));
      },
    });
  };
  const over = (key: string | null): void => {
    hovered.current = key === null ? null : { key, of: doc };
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  return { run, chosen, no, offered, drawn, surfaceOf, pointOf, press, whole, clicked, over };
}
