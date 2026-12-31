/* The layout of a dependency graph, and its menus, keys and mouse. */
import {
  type Change,
  type DeepReadonly,
  type Item,
  KEYS,
  type KeyScope,
  type MenuEntry,
  type Point,
  type ToolHost,
  addsToSelection,
  canvasKeys,
  follow,
  onPlane,
  placeNow,
  still,
  take,
  thingAt,
} from '../../../../../../core/client/portal/tool/kit';
import { type Curve, type Placed, across, laidOut } from '../layout';
import {
  BOX,
  type Finding,
  ROW,
  addBelow,
  addDependency,
  addDependencyToNew,
  addRight,
  attached,
  elementOfId,
  moveNode,
  relabel,
  removeElements,
  turn,
} from '../../format/operations';
import { ARROWS, WAYS } from '../opened';
import { nth } from '../../../../../../core/platform/present';
import { followElements } from '../follow';
import type { DependencyDocument } from '../../document';
import type { GraphState } from './graph-state';

/** What the other parts of the page take from here. */
export interface GraphGesturesParts {
  readonly boxes: Placed[];
  readonly curves: Array<Curve | null>;
  /* where on the plane the graph and its notes are counted from */
  readonly origin: Point;
  readonly width: number;
  readonly height: number;
  readonly placeOf: (x: number, y: number) => Point;
  readonly findingOf: ReadonlyMap<string, Finding>;
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  readonly connect: (event: PointerEvent, at: number, right: boolean) => void;
  readonly pressNode: (at: number) => (event: PointerEvent) => void;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
}

/* what it is handed */
interface GraphGesturesPartsGiven {
  readonly host: ToolHost;
  readonly item: Item;
  readonly locked: boolean;
  readonly change: Change<DependencyDocument>;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly doc: DeepReadonly<DependencyDocument>;
}

/** The layout of a dependency graph, and its menus, keys and mouse. */
export function makeGraphGestures(
  { host, item, locked, change, choose, picked, pick, doc }: GraphGesturesPartsGiven,
  {
    plane,
    findings,
    selecting,
    no,
    run,
    offered,
    rename,
    renamingNow,
    renaming,
    drawnNow,
    drawBand,
    refuse,
    relating,
  }: GraphState,
): GraphGesturesParts {
  const { boxes, curves, moved, width, height } = laidOut(doc);
  /* where the document places a point of the page, as a node's left edge and the middle of its row */
  const placeOf = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: on.y - moved.y - BOX.height / 2 };
  };
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
  /* what can be done to a node or a dependency, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    const [what, place] = element.split('.');
    const at = Number(place);
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, all));
          },
        },
        ...offered(),
      ];
    }
    if (what === 'd') {
      if (!doc.relations[at]) {
        return [];
      }
      return [
        {
          label: 'Relabel',
          shortcut: KEYS.rename,
          disabled: no,
          action: () => {
            rename(element);
          },
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled: no,
          action: () => {
            run(d => turn(d, at));
          },
        },
        '-',
        {
          label: 'Delete',
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => removeElements(d, [element]));
          },
        },
        ...offered(),
      ];
    }
    if (!doc.elements[at]) {
      return [];
    }
    const going = attached(doc, at).length;
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      /* linked with an item of another document (ide-links), by its id */
      host.links.entry(item, doc.elements[at].id, no),
      '-',
      {
        label: 'Add Node to the Right',
        shortcut: KEYS.addChild,
        disabled: no,
        action: () => {
          run(d => addRight(d, at), true);
        },
      },
      {
        label: 'Add Node Below',
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      '-',
      {
        label: 'Delete',
        sub: going ? `With the ${going === 1 ? 'dependency' : `${going} dependencies`} attached to it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      ...offered(),
    ];
  };
  /* the label typed in place is the element's label */
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const [what, place] = element.split('.');
    const was = what === 'n' ? doc.elements[Number(place)]?.label : doc.relations[Number(place)]?.label;
    if (locked || (what === 'n' && was === undefined) || text.trim() === (was ?? '')) {
      return;
    }
    void change(d => {
      relabel(d, element, text);
    });
  };
  /* the keys of the graph, as every canvas has them (keys.ts), and the arrows, which move the selected nodes by ten
     points, by one with Shift */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      const step = !event.ctrlKey && !event.metaKey && !event.altKey && ARROWS[event.key];
      const moving = selecting.ids.filter(one => one.startsWith('n.') && doc.elements[Number(one.slice(2))]);
      if (!step || !moving.length) {
        return false;
      }
      if (locked) {
        return true;
      }
      const far = event.shiftKey ? 1 : 10;
      void change(d => {
        for (const one of moving) {
          moveNode(d, Number(one.slice(2)), step[0] * far, step[1] * ROW);
        }
      }, picked);
      return true;
    },
  });
  drawnNow.current = { doc, run, placeOf };
  /* Draws a dependency from a node's side (right: it depends on what it is let go on; left: what it is let go on
     depends on it) to the pointer, and once it is let go makes it: on another node, the dependency; on the empty
     canvas, a new node there and the dependency, as one change; on the node itself, nothing. */
  const connect = (event: PointerEvent, at: number, right: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the graph are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    const box = nth(boxes, at);
    const anchor = { x: right ? box.x + BOX.width : box.x, y: box.y + BOX.height / 2 };
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const pointer = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand((right ? across(anchor, pointer) : across(pointer, anchor)).d);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`n.${at}`);
          return;
        }
        /* let go in the graph as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { doc, run, placeOf };
        const own = placeNow(followElements, doc, drawn.doc, `n.${at}`);
        if (own < 0) {
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === String(own)) {
          refuse('A node cannot depend on itself.');
          return;
        }
        refuse(null);
        if (target === null) {
          const point = drawn.placeOf(now.clientX, now.clientY);
          drawn.run(d => addDependencyToNew(d, own, right, point), true);
          return;
        }
        const other = Number(target);
        const [from, to] = right ? [own, other] : [other, own];
        drawn.run(d => addDependency(d, from, to) || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* a press on a node: with Relation it starts a dependency, and otherwise selects it and moves what is selected */
  const pressNode = (at: number) => {
    const press = selecting.press(`n.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `n.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, at, true);
      } else {
        press(event);
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const element = elementOfId(doc, id);
    if (element?.startsWith('n.')) {
      const box = nth(boxes, Number(element.slice(2)));
      return { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const curve = element ? curves[Number(element.slice(2))] : null;
    return curve
      ? {
          x: Math.min(curve.start.x, curve.end.x),
          y: Math.min(curve.start.y, curve.end.y) - 6,
          width: Math.abs(curve.end.x - curve.start.x),
          height: Math.abs(curve.end.y - curve.start.y) + 12,
        }
      : undefined;
  };
  return {
    boxes,
    curves,
    origin: moved,
    width,
    height,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressNode,
    boxOf,
  };
}
