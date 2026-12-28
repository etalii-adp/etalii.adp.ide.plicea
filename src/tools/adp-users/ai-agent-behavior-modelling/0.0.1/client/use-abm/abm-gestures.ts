/* The mouse on the surface of an agent behavior model: moving, relating and pointing at its elements. */
import { useMemo } from 'preact/hooks';
import { type Laid, elementOf, laidOut, nodeIdOf } from '../opened';
import { type Dragging, laidLanding, landingOf, offsetsOf } from '../drawn-abm';
import { addsToSelection, follow, onPlane, still, take, thingAt } from '../../../../../../core/client/portal/tool/kit';
import { NODE, arranged, dropOf, subtreeOf } from '../../format/layout';
import { followElements } from '../follow';
import { moveNode, whyNotUnder } from '../../format/move-node';
import { present } from '../../../../../../core/platform/present';
import { dropNode } from '../../format/arrange';
import type { AbmState } from './abm-state';
import type { AbmOperationsParts } from './abm-operations';

/** What the other parts of the page take from here. */
export interface AbmGestures {
  readonly laid: Laid;
  readonly menu: (event: MouseEvent) => void;
  readonly pressNode: (id: string) => (event: PointerEvent) => void;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly pointed: (event: PointerEvent) => void;
  readonly away: () => void;
  readonly unfollow: (event: PointerEvent) => void;
}

/** The mouse on the surface of an agent behavior model: moving, relating and pointing at its elements. */
export function useAbmGestures(
  {
    dragging,
    behavior,
    stored,
    landing,
    text,
    drawnNow,
    run,
    plane,
    locked,
    drawBand,
    pick,
    refuse,
    registration,
    drag,
    held,
    settle,
    saveArranged,
    selecting,
    renaming,
    relating,
    host,
    shared,
    together,
  }: AbmState,
  { actions, everything }: AbmOperationsParts,
): AbmGestures {
  const laid = useMemo(
    () =>
      dragging
        ? laidOut(behavior, stored, dragging.offsets)
        : landing
          ? laidLanding(behavior, text, landing)
          : laidOut(behavior, stored),
    [behavior, stored, dragging, landing],
  );
  drawnNow.current = { text, behavior, run };
  /* Draws a line from a node to the pointer, and once it is let go on another node moves that one, with everything
     beneath it, under the first as its last child. */
  const connect = (event: PointerEvent, id: string): void => {
    const surface = plane.current;
    const from = laid.byId.get(id);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const point = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand(
          `M${(from.x + NODE.width / 2).toFixed(1)} ${(from.y + NODE.height).toFixed(1)}L${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
        );
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(elementOf(id));
          return;
        }
        /* let go in the tree as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { text, behavior, run };
        const own = nodeIdOf(followElements({ text }, { text: drawn.text }).at(elementOf(id)) ?? '');
        const parent = own ? drawn.behavior.byId.get(own) : undefined;
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === null || !own || !parent || target === own) {
          return;
        }
        const child = drawn.behavior.byId.get(target);
        const why = child
          ? child.parent === own
            ? 'That node is already there.'
            : whyNotUnder(drawn.behavior, child, parent)
          : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        drawn.run(now => moveNode(now, target, own));
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A node pressed and dragged carries everything beneath it, its row follows it up and down, and the siblings it
     passes step aside; let go, the row keeps its height and the node its new place among its siblings. */
  const carry = (event: PointerEvent, id: string): void => {
    const surface = plane.current;
    const start = laid.byId.get(id);
    if (!surface || !start || locked || event.button) {
      return;
    }
    const from = onPlane(surface, { x: event.clientX, y: event.clientY });
    let going: Dragging | null = null;
    const corners = arranged(behavior, stored);
    const own = present(corners.get(id), 'corners.get(id)');
    const move = (now: PointerEvent): void => {
      const at = onPlane(surface, { x: now.clientX, y: now.clientY });
      const [dx, dy] = [at.x - from.x, at.y - from.y];
      if (!going && Math.hypot(dx, dy) < 4) {
        return;
      }
      const drop = dropOf(behavior, corners, id, { x: own.x + dx, y: own.y + dy });
      if (!drop) {
        return;
      }
      /* the others step aside to where the drop would put them; where it would change nothing, they stay */
      const made = drop.nothing ? null : dropNode(text, registration.text, id, { x: own.x + dx, y: own.y + dy });
      const offsets =
        made && made.refused === undefined
          ? offsetsOf(behavior, corners, landingOf({ text, registration: registration.text }, made))
          : new Map(drop.offsets);
      for (const member of subtreeOf(behavior, id)) {
        offsets.set(member, { dx, dy });
      }
      going = { id, offsets, dx, dy };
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
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      const drop = dropOf(behavior, corners, id, { x: own.x + was.dx, y: own.y + was.dy });
      if (!drop || drop.nothing) {
        return;
      }
      const made = dropNode(text, registration.text, id, { x: own.x + was.dx, y: own.y + was.dy });
      if (made.refused === undefined) {
        settle(landingOf({ text, registration: registration.text }, made));
      }
      void saveArranged(made, 'Move node');
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a node: with Relation it starts a line, and otherwise selects it and carries it */
  const pressNode = (id: string) => {
    const press = selecting.press(elementOf(id));
    return (event: PointerEvent): void => {
      if (renaming === elementOf(id)) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, id);
      } else {
        press(event);
        if (!addsToSelection(event)) {
          carry(event, id);
        }
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const box = laid.byId.get(id);
    return box && { x: box.x, y: box.y, width: NODE.width, height: NODE.height };
  };
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el]');
    const element = on?.getAttribute('data-el') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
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
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return { laid, menu, pressNode, boxOf, pointed, away, unfollow };
}
