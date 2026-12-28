/* The keys of a mind map, and pressing and dragging its nodes. */
import {
  type Change,
  type DeepReadonly,
  type KeyScope,
  onPlane,
  still,
  take,
} from '../../../../../../core/client/portal/tool/kit';
import { dropOn, walk } from '../drawn-mind-map';
import { followNodes } from '../follow';
import { moveTo, moveUnder, parentOf, placeOf } from '../../format/operations';
import type { Placed } from '../laid-out';
import type { MindMapDocument } from '../../document';
import type { MapState } from './map-state';
import type { MapOperationsParts } from './map-operations';

/** What the other parts of the page take from here. */
export interface MapKeysParts {
  readonly keys: KeyScope;
  readonly press: (event: PointerEvent, pressed: string) => void;
}

/* what it is handed */
interface MapKeysPartsGiven {
  readonly picked: string;
  readonly doc: DeepReadonly<MindMapDocument>;
  readonly change: Change<MindMapDocument>;
  readonly locked: boolean;
}

/** The keys of a mind map, and pressing and dragging its nodes. */
export function makeMapKeys(
  { picked, doc, change, locked }: MapKeysPartsGiven,
  { renaming, notes, laid, drawnNow, plane, drag, focusing }: MapState,
  { node, actions, mark }: MapOperationsParts,
): MapKeysParts {
  /* The keys (keys.ts): those of the menu of the node or note that is selected, and besides them the arrows, which go
     from node to node, or to the central topic where none is selected. */
  const keys: KeyScope = {
    commands: () => {
      if (renaming) {
        return [];
      }
      const notesNow = notes.commands();
      return notesNow.length ? notesNow : node(picked) ? actions(picked) : [];
    },
    keys: event => {
      if (renaming || notes.key(event)) {
        return !renaming;
      }
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      const path = node(picked) ? picked : '';
      if (!path) {
        mark('r');
      } else {
        const from = laid.current.find(one => one.path === path);
        const to = from && walk(laid.current, from, event.key);
        if (to) {
          mark(to.path);
        }
      }
      return true;
    },
  };
  drawnNow.current = { doc, change };
  /* a node that is pressed and moved goes up or down among its siblings, which make room for it at once, or onto
     another node, which it goes under once it is let go there */
  const press = (event: PointerEvent, pressed: string): void => {
    if (event.button || pressed === 'r' || locked || renaming) {
      return;
    }
    /* the map the node is dragged in, what changes it and the node's path there: those of now, also once somebody else
       changed the map while it is dragged */
    let of = drawnNow.current;
    let path = pressed;
    let gone = false;
    const catchUp = (): void => {
      const now = drawnNow.current;
      if (now.doc === of.doc) {
        return;
      }
      const at = followNodes(of.doc, now.doc).at(path);
      gone ||= at === undefined;
      path = at ?? path;
      parent = parentOf(path);
      to = to === null ? null : placeOf(path);
      target = undefined;
      of = now;
    };
    /* the node is moved among its siblings, and the plane stays where it is */
    take(event);
    const [x, y] = [event.clientX, event.clientY];
    let parent = parentOf(path);
    let to: number | null = null;
    let target: string | undefined;
    const move = (moved: PointerEvent): void => {
      catchUp();
      if (gone) {
        return;
      }
      if (to === null && still(moved.clientX - x, moved.clientY - y)) {
        return;
      }
      const at = plane.current && onPlane(plane.current, { x: moved.clientX, y: moved.clientY });
      if (!at) {
        return;
      }
      const was = to;
      to ??= placeOf(path);
      /* the node it is dragged over, as the map is drawn now, with the dragged node where it is now */
      const now = `${parent}.${to}`;
      const over = dropOn(laid.current, now, at);
      if (over?.swap !== undefined) {
        to = over.swap;
      } else if (!over) {
        /* Over no node: the sibling nearest the pointer, where they are drawn now, is the place it goes to, once the
           pointer is past its middle from where the dragged node is, so that a sibling is not moved aside before it
           can be reached and let go onto. */
        const own = laid.current.find(one => one.path === now);
        let nearest: Placed | undefined;
        let best = Infinity;
        for (const one of laid.current) {
          if (one.path === 'r' || one.path === now || parentOf(one.path) !== parent) {
            continue;
          }
          const far = Math.hypot(one.x + one.width / 2 - at.x, one.y + one.height / 2 - at.y);
          if (far < best) {
            [best, nearest] = [far, one];
          }
        }
        const middle = nearest ? nearest.y + nearest.height / 2 : 0;
        if (own && nearest && (own.y < nearest.y ? at.y > middle : at.y < middle)) {
          to = placeOf(nearest.path);
        }
      }
      const onto = over?.onto;
      if (to !== was || onto !== target) {
        target = onto;
        drag({ path, to, of: of.doc, onto });
      }
    };
    const end = (): void => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', end, true);
      removeEventListener('pointercancel', end, true);
      catchUp();
      if (to === null || gone) {
        drag(null);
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
      const place = to;
      if (target !== undefined) {
        /* the node goes under the one it was let go onto: in the map as it was drawn, the dragged node at its place */
        const under = target;
        let next = '';
        focusing.current = true;
        void of
          .change(
            doc => {
              moveTo(doc, path, place);
              next = moveUnder(doc, `${parent}.${place}`, under);
            },
            () => next,
          )
          .finally(() => {
            focusing.current = true;
            drag(null);
          });
        return;
      }
      if (place === placeOf(path)) {
        drag(null);
        return;
      }
      focusing.current = true;
      void of
        .change(doc => void moveTo(doc, path, place), `${parent}.${place}`)
        .finally(() => {
          focusing.current = true;
          drag(null);
        });
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    addEventListener('pointercancel', end, true);
  };
  return { keys, press };
}
