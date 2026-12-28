/* The boxes of a project's structure: resizing and opening them. */
import { elementOf, resizeElement, sized } from '../../operations';
import {
  type Change,
  type Item,
  type ToolHost,
  follow,
  onPlane,
  still,
  take,
} from '../../../../../../core/client/portal/tool/kit';
import { type Doc, fileOf } from '../opened';
import type { Box } from '../layout';
import type { StructureDocument } from '../../document';
import type { StructureState } from './structure-state';

/** What the other parts of the page take from here. */
export interface StructureBoxesParts {
  readonly resize: (event: PointerEvent, id: string) => void;
  readonly open: (id: string) => void;
  readonly boxOf: (id: string) => Box | undefined;
}

/* what it is handed */
interface StructureBoxesPartsGiven {
  readonly locked: boolean;
  readonly change: Change<StructureDocument>;
  readonly host: ToolHost;
  readonly item: Item;
}

/** The boxes of a project's structure: resizing and opening them. */
export function makeStructureBoxes(
  { locked, change, host, item }: StructureBoxesPartsGiven,
  { plane, doc, live, rename, boxes, curves }: StructureState,
): StructureBoxesParts {
  /* a drag of the corner of an element resizes it, drawn as it goes */
  const resize = (event: PointerEvent, id: string): void => {
    const room = plane.current;
    const one = elementOf(doc, id);
    if (!room || !one || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    const from = onPlane(room, { x: event.clientX, y: event.clientY });
    let size: { width: number; height: number } | undefined;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!size && still(dx, dy)) {
          return;
        }
        const at = onPlane(room, { x: now.clientX, y: now.clientY });
        size = sized(one.is, one.width + at.x - from.x, one.height + at.y - from.y);
        if (live.doc) {
          const draft = structuredClone(live.doc) as Doc;
          resizeElement(draft, id, size.width, size.height);
          live.show(draft);
        }
      },
      up: () => {
        const to = size;
        if (!to) {
          return;
        }
        void change(d => {
          resizeElement(d, id, to.width, to.height);
        }, id).finally(() => {
          live.show(null);
        });
      },
      cancel: () => {
        live.show(null);
      },
    });
  };
  /* a double click opens the file of a type, and types in the label of a figure or an arrow */
  const open = (id: string): void => {
    const one = elementOf(doc, id);
    if (one?.is === 'type') {
      const file = fileOf(host, item, one);
      if (file) {
        host.shell.openDoc(file);
      }
    } else if (!locked) {
      rename(id);
    }
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): Box | undefined => {
    const box = boxes.get(id);
    if (box) {
      return box;
    }
    const curve = curves.get(id);
    return (
      curve && {
        x: Math.min(curve.start.x, curve.end.x),
        y: Math.min(curve.start.y, curve.end.y) - 6,
        width: Math.abs(curve.end.x - curve.start.x),
        height: Math.abs(curve.end.y - curve.start.y) + 12,
      }
    );
  };
  return { resize, open, boxOf };
}
