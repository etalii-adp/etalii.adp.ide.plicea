/* The layout of a cascading dependency graph, and its menus, keys and mouse. */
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
import { type Line, type Placed, across, laidOut } from '../layout';
import { type Cascaded, cascade } from '../../format/cascade';
import { ARROWS, GREEN, WAYS } from '../opened';
import {
  BOX,
  type Finding,
  addBelow,
  addDependency,
  addDependencyToNew,
  addRight,
  attached,
  elementOfId,
  moveElement,
  removeElements,
  rename as renameElement,
  toggleCritical,
  turn,
} from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';
import { followElements } from '../follow';
import type { CascadingDocument } from '../../document';
import type { CascadingState } from './cascading-state';

/** What the other parts of the page take from here. */
export interface CascadingGesturesParts {
  readonly boxes: Placed[];
  readonly lines: Array<Line | null>;
  /* where on the plane the graph and its notes are counted from */
  readonly origin: Point;
  readonly width: number;
  readonly height: number;
  readonly stateOf: (id: string) => Cascaded;
  readonly placeOf: (x: number, y: number) => Point;
  readonly findingOf: ReadonlyMap<string, Finding>;
  readonly actions: (element: string) => MenuEntry[];
  readonly typed: (element: string, text: string) => void;
  readonly keys: KeyScope;
  readonly connect: (event: PointerEvent, at: number, out: boolean) => void;
  readonly pressElement: (at: number) => (event: PointerEvent) => void;
  readonly boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
}

/* what it is handed */
interface CascadingGesturesPartsGiven {
  readonly host: ToolHost;
  readonly item: Item;
  readonly locked: boolean;
  readonly change: Change<CascadingDocument>;
  readonly choose: ((way: string) => void) | undefined;
  readonly picked: string;
  readonly pick: (element: string) => void;
  readonly doc: DeepReadonly<CascadingDocument>;
}

/** The layout of a cascading dependency graph, and its menus, keys and mouse. */
export function makeCascadingGestures(
  { host, item, locked, change, choose, picked, pick, doc }: CascadingGesturesPartsGiven,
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
  }: CascadingState,
): CascadingGesturesParts {
  const { boxes, lines, moved, width, height } = laidOut(doc);
  const states = cascade(doc);
  const stateOf = (id: string): Cascaded => states.get(id) ?? GREEN;
  const placeOf = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }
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
      if (!doc.dependencies[at]) {
        return [];
      }
      return [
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
    const shown = doc.elements[at];
    if (!shown) {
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
      host.links.entry(item, shown.id, no),
      {
        label: shown.critical ? 'Not Critical' : 'Critical',
        icon: 'flag',
        disabled: no,
        action: () => {
          run(d => toggleCritical(d, at));
        },
      },
      '-',
      {
        label: 'Add Element to the Right',
        shortcut: KEYS.addChild,
        disabled: no,
        action: () => {
          run(d => addRight(d, at), true);
        },
      },
      {
        label: 'Add Element Below',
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
  const typed = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const at = Number(element.slice(2));
    const was = doc.elements[at]?.name;
    if (locked || was === undefined || text.trim() === was) {
      return;
    }
    void change(d => {
      renameElement(d, at, text);
    });
  };
  /* the keys of the graph, as every canvas has them (keys.ts), and the arrows, which move the selected elements by ten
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
      const moving = selecting.ids.filter(one => one.startsWith('e.') && doc.elements[Number(one.slice(2))]);
      if (!step || !moving.length) {
        return false;
      }
      if (locked) {
        return true;
      }
      const far = event.shiftKey ? 1 : 10;
      void change(d => {
        for (const one of moving) {
          moveElement(d, Number(one.slice(2)), step[0] * far, step[1] * far);
        }
      }, picked);
      return true;
    },
  });
  drawnNow.current = { doc, run, placeOf };
  /* Draws a dependency from an element's side (out: what it is let go on depends on it; in: it depends on what it is
     let go on) to the pointer, and once it is let go makes it. */
  const connect = (event: PointerEvent, at: number, out: boolean): void => {
    const surface = plane.current;
    if (!surface || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    const box = nth(boxes, at);
    const anchor = { x: out ? box.x + BOX.width : box.x, y: box.y + BOX.height / 2 };
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        const pointer = onPlane(surface, { x: now.clientX, y: now.clientY });
        drawBand((out ? across(anchor, pointer) : across(pointer, anchor)).d);
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`e.${at}`);
          return;
        }
        /* let go in the graph as it is drawn by now, which somebody else may have changed since the press */
        const drawn = drawnNow.current ?? { doc, run, placeOf };
        const own = placeNow(followElements, doc, drawn.doc, `e.${at}`);
        if (own < 0) {
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-element');
        if (target === String(own)) {
          refuse('An element cannot depend on itself.');
          return;
        }
        refuse(null);
        if (target === null) {
          const point = drawn.placeOf(now.clientX, now.clientY);
          drawn.run(d => addDependencyToNew(d, own, out, point), true);
          return;
        }
        const other = Number(target);
        const [from, to] = out ? [own, other] : [other, own];
        drawn.run(d => addDependency(d, from, to) || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  const pressElement = (at: number) => {
    const press = selecting.press(`e.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `e.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, at, true);
      } else {
        press(event);
      }
    };
  };
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    const element = elementOfId(doc, id);
    if (element?.startsWith('e.')) {
      const box = nth(boxes, Number(element.slice(2)));
      return { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const line = element ? lines[Number(element.slice(2))] : null;
    return line
      ? { x: line.bounds.x, y: line.bounds.y - 6, width: line.bounds.width, height: line.bounds.height + 12 }
      : undefined;
  };
  return {
    boxes,
    lines,
    origin: moved,
    width,
    height,
    stateOf,
    placeOf,
    findingOf,
    actions,
    typed,
    keys,
    connect,
    pressElement,
    boxOf,
  };
}
