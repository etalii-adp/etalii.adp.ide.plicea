/* The mouse and the keys on the surface of a Sankey diagram. */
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
import { type SankeyShown, WAYS } from '../opened';
import { type Dragging, slotOf, walked } from '../drawn-sankey';
import { GEOMETRY } from '../arranging/geometry';
import { followElements } from '../follow';
import { addFlow, placeInColumn, whyNotFlow } from '../operations';
import { nth, present } from '../../../../../../core/platform/present';
import { elementOfId } from '../arranging/thickness-and-findings';
import type { SankeyState } from './sankey-state';
import type { SankeyOperations } from './sankey-operations';

/** What the surface calls when it is pressed, pointed at or typed on. */
export interface SankeyGestures {
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent) => void;
  readonly pressNode: (at: number) => (event: PointerEvent) => void;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  readonly pointed: (event: PointerEvent) => void;
  readonly away: () => void;
  readonly unfollow: (event: PointerEvent) => void;
}

/* what it is handed */
interface SankeyGesturesGiven extends Pick<SankeyShown, 'locked' | 'doc' | 'pick' | 'picked' | 'host'> {
  readonly choose: SankeyShown['choose'];
  readonly together: SankeyShown['together'];
}

/** The mouse and the keys on the surface of a Sankey diagram. */
export function makeSankeyGestures(
  { locked, choose, doc, pick, picked, host, together }: SankeyGesturesGiven,
  {
    selecting,
    renaming,
    drawnNow,
    run,
    plane,
    drawBand,
    refuse,
    drag,
    held,
    relating,
    everything,
    shared,
  }: SankeyState,
  { actions, laid }: SankeyOperations,
): SankeyGestures {
  /* the keys of the diagram, as every canvas has them (keys.ts), and the arrows, which walk a column and along the
     flows */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!doc || !laid || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey) {
        return false;
      }
      if (event.shiftKey || selecting.ids.length > 1) {
        return false;
      }
      const [what, place] = (selecting.ids[0] ?? '').split('.');
      const at = Number(place);
      if (what === 'f' && doc.flows[at]) {
        return false;
      }
      if (what === 'n' && doc.nodes[at]) {
        const next = walked(doc, at, event.key);
        if (next >= 0) {
          pick(`n.${next}`);
        }
        return true;
      }
      if (!laid.bars[0]) {
        return false;
      }
      pick(`n.${laid.bars[0].at}`);
      return true;
    },
  });
  drawnNow.current = doc && { doc, run };
  /* Draws a flow from a node to the pointer, and once it is let go makes it: on another node, a flow from the first to
     the second; on the node itself or beside every node, nothing. */
  const connect = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const from = laid?.byNode.get(at);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the diagram are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    const start = { x: from.x + GEOMETRY.width, y: from.y + from.height / 2 };
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const point = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand(`M${start.x.toFixed(1)} ${start.y.toFixed(1)}L${point.x.toFixed(1)} ${point.y.toFixed(1)}`);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`n.${at}`);
          return;
        }
        /* let go in the diagram as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current;
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        const own = doc && drawn ? placeNow(followElements, doc, drawn.doc, `n.${at}`) : -1;
        if (target === null || !drawn || own < 0) {
          return;
        }
        const other = Number(target);
        const { nodes } = drawn.doc;
        const why = nodes[other] ? whyNotFlow(drawn.doc, nth(nodes, own).id, nodes[other].id) : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        drawn.run(d => addFlow(d, own, other) || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A node pressed and dragged up or down takes another place in its column once it is let go: the nodes it passes
     make room for it. */
  const carry = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const bar = laid?.byNode.get(at);
    if (!surface || !bar || !laid || locked || event.button || !doc) {
      return;
    }
    const column = nth(laid.columns, bar.column).map(place =>
      present(laid.byNode.get(place), 'laid.byNode.get(place)'),
    );
    const startY = onPlane(surface, { x: event.clientX, y: event.clientY }).y;
    let going: Dragging | null = null;
    const move = (now: PointerEvent): void => {
      const y = onPlane(surface, { x: now.clientX, y: now.clientY }).y;
      if (!going && Math.abs(y - startY) < 4) {
        return;
      }
      const dy = y - startY;
      going = { at, dy, slot: slotOf(column, bar, bar.y + bar.height / 2 + dy) };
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
      /* the click that letting go gives is not one on the node */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      run(d => placeInColumn(d, at, bar.y + bar.height / 2 + was.dy) || picked);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a node: with Relation it starts a flow, and otherwise selects it and carries it up or down */
  const pressNode = (at: number) => {
    const press = selecting.press(`n.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `n.${at}`) {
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
    if (element?.startsWith('n.')) {
      const bar = laid.byNode.get(Number(element.slice(2)));
      return bar && { x: bar.x, y: bar.y, width: GEOMETRY.width, height: bar.height };
    }
    const band = element ? laid.byFlow.get(Number(element.slice(2))) : undefined;
    return band
      ? {
          x: band.from.x + GEOMETRY.width,
          y: Math.min(band.y0, band.y1) - band.thickness / 2,
          width: band.to.x - band.from.x - GEOMETRY.width,
          height: Math.abs(band.y1 - band.y0) + band.thickness,
        }
      : undefined;
  };
  /* the context menu of the surface: of what was right-clicked, and otherwise of the diagram */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el],[data-link]');
    const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the diagram is shared */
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
  return { keys, menu, pressNode, boxOf, pointed, away, unfollow };
}
