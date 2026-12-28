/* The keys and the mouse on an organization structure: naming, relating and moving its units. */
import { addLine, elementOfId, relabel, whyNotLine } from '../folds-lines-and-findings';
import {
  type KeyScope,
  addsToSelection,
  canvasKeys,
  follow,
  onPlane,
  placeNow,
  still,
  take,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import { WAYS } from '../opened';
import { type Dragging, type OrgShown, STILL, walked } from '../drawn-org-chart';
import { moveUnder, parentOf, topsOf, whyNotUnder } from '../operations';
import { BOX, type Laid, laidOut, toPoint } from '../layout';
import { followElements } from '../follow';
import { nth } from '../../../../../../core/platform/present';
import type { OrgState } from './org-state';
import type { OrgOperationsParts } from './org-operations';

/** What the other parts of the page take from here. */
export interface OrgGesturesParts {
  readonly laid: Laid | null;
  readonly typedIn: (element: string, text: string) => void;
  readonly stopTyping: () => void;
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent) => void;
  readonly pressUnit: (at: number) => (event: PointerEvent) => void;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly pointed: (event: PointerEvent) => void;
  readonly away: () => void;
  readonly unfollow: (event: PointerEvent) => void;
}

/* what it is handed */
interface OrgGesturesPartsGiven extends Pick<OrgShown, 'doc' | 'locked' | 'change' | 'pick' | 'picked' | 'host'> {
  readonly choose: OrgShown['choose'];
  readonly together: OrgShown['together'];
}

/** The keys and the mouse on an organization structure: naming, relating and moving its units. */
export function makeOrgGestures(
  { doc, locked, change, choose, pick, picked, host, together }: OrgGesturesPartsGiven,
  {
    renamingNow,
    rename,
    selecting,
    renaming,
    drawnNow,
    plane,
    drawBand,
    refuse,
    drag,
    held,
    relating,
    shared,
  }: OrgState,
  { actions, run, everything }: OrgOperationsParts,
): OrgGesturesParts {
  /* the name typed in place is the element's name or label */
  const typedIn = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!doc) {
      return;
    }
    const [what, place] = element.split('.');
    const was = what === 'u' ? doc.units[Number(place)]?.name : doc.lines[Number(place)]?.label;
    if (locked || (what === 'u' && was === undefined) || text.trim() === (was ?? '')) {
      return;
    }
    void change(d => {
      relabel(d, element, text);
    });
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  /* the keys of the chart, as every canvas has them (keys.ts), and the arrows, which walk the chart */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!doc || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const [what, place] = (selecting.ids[0] ?? '').split('.');
      const at = Number(place);
      if (what === 'u' && doc.units[at]) {
        const next = walked(doc, at, event.key);
        if (next >= 0) {
          pick(`u.${next}`);
        }
        return true;
      }
      const first = topsOf(doc)[0];
      if (first === undefined || what === 'l') {
        return false;
      }
      pick(`u.${first}`);
      return true;
    },
  });
  const laid = doc ? laidOut(doc) : null;
  drawnNow.current = doc && { doc, run };
  /* Draws a line from a unit to the pointer, and once it is let go makes it: on another unit, a dotted line from the
     first to the second; on the unit itself or beside every unit, nothing. */
  const connect = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const from = laid?.byUnit.get(at);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the chart are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        drawBand(toPoint(from, onPlane(surface, { x: now.clientX, y: now.clientY })));
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`u.${at}`);
          return;
        }
        /* let go in the chart as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current;
        const target = thingAt(surface, now.clientX, now.clientY, 'data-unit');
        const own = doc && drawn ? placeNow(followElements, doc, drawn.doc, `u.${at}`) : -1;
        if (target === null || !drawn || own < 0) {
          return;
        }
        const other = Number(target);
        const { units } = drawn.doc;
        const why = units[other] ? whyNotLine(drawn.doc, nth(units, own).id, units[other].id, 'dotted') : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        drawn.run(d => addLine(d, own, other, 'dotted') || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A unit pressed and dragged onto another goes under it, with everything under it, once it is let go there. */
  const carry = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    if (!surface || locked || event.button || !doc) {
      return;
    }
    const [x, y] = [event.clientX, event.clientY];
    let going: Dragging | null = null;
    let runs = run;
    const move = (now: PointerEvent): void => {
      if (!going && Math.hypot(now.clientX - x, now.clientY - y) < STILL) {
        return;
      }
      /* over the chart as it is drawn by now, which somebody else may have changed since the press */
      const drawn = drawnNow.current ?? { doc, run };
      const own = placeNow(followElements, doc, drawn.doc, `u.${at}`);
      if (own < 0) {
        going = null;
        drag(null);
        return;
      }
      const target = thingAt(surface, now.clientX, now.clientY, 'data-unit');
      const over = target === null ? -1 : Number(target);
      const onto = over >= 0 && over !== parentOf(drawn.doc, own) && !whyNotUnder(drawn.doc, own, over) ? over : -1;
      runs = drawn.run;
      going = { at: own, point: onPlane(surface, { x: now.clientX, y: now.clientY }), onto };
      drag(going);
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('pointercancel', end, true);
      drag(null);
      held.ended();
    };
    const up = (): void => {
      const was = going;
      end();
      if (!was) {
        return;
      }
      /* the click that letting go gives is not one on the unit */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      if (was.onto >= 0) {
        runs(d => moveUnder(d, was.at, was.onto));
      }
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a unit: with Relation it starts a line, and otherwise selects it and carries it onto another */
  const pressUnit = (at: number) => {
    const press = selecting.press(`u.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `u.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, at);
      } else {
        press(event);
        if (!addsToSelection(event)) {
          carry(event, at);
        }
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    if (!doc || !laid) {
      return undefined;
    }
    const element = elementOfId(doc, id);
    if (element?.startsWith('u.')) {
      const box = laid.byUnit.get(Number(element.slice(2)));
      return box && { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const curve = element ? laid.curves[Number(element.slice(2))] : null;
    return curve
      ? {
          x: Math.min(curve.start.x, curve.end.x),
          y: Math.min(curve.start.y, curve.end.y) - 6,
          width: Math.abs(curve.end.x - curve.start.x),
          height: Math.abs(curve.end.y - curve.start.y) + 12,
        }
      : undefined;
  };
  /* the context menu of the surface: of what was right-clicked, and otherwise of the chart */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el],[data-link]');
    const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the chart is shared */
  const pointed = (event: PointerEvent): void => {
    if (shared) {
      together?.report({ pointer: onPlane(event.currentTarget as Element, { x: event.clientX, y: event.clientY }) });
    }
  };
  const away = (): void => {
    if (shared) {
      together?.report({ pointer: null });
    }
  };
  /* a page that moves its surface itself follows no one */
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return { laid, typedIn, stopTyping, keys, menu, pressUnit, boxOf, pointed, away, unfollow };
}
