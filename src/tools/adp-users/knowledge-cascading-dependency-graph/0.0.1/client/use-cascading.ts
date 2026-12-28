/* What the canvas of a cascading dependency graph does: choosing, dragging and linking. */
import {
  type DeepReadonly,
  KEYS,
  type MenuEntry,
  type Point,
  RELATION,
  type Shown,
  addsToSelection,
  canvasKeys,
  follow,
  middleOf,
  onPlane,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  useLive,
  useRenaming,
  placeNow,
} from '../../../../../core/client/portal/tool/kit';
import { followElements } from './follow';
import type { CascadingDocument } from '../document';
import { ARROWS, GREEN, type Together, WAYS } from './opened';
import type { DrawnCascading } from './drawn-cascading';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  BOX,
  type Finding,
  addBelow,
  addDependency,
  addDependencyToNew,
  addElementAt,
  addRight,
  attached,
  elementOfId,
  findingsOf,
  idOfElement,
  moveElement,
  removeElements,
  rename as renameElement,
  toggleCritical,
  turn,
} from './operations';
import { across, laidOut } from './layout';
import { type Cascaded, cascade } from './cascade';
import { nth } from '../../../../../core/platform/present';

/* what Cascading shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useCascading({
  host,
  item,
  doc: kept,
  picked,
  pick,
  locked,
  change,
  up,
  way,
  choose,
  together,
  renaming: naming,
  rename: name,
}: Shown<CascadingDocument> & { together?: Together }): DrawnCascading {
  const [doc, live] = useLive<CascadingDocument>(kept);
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the element whose name is typed in place */
  const { renaming, rename, renamingNow } = useRenaming({ renaming: naming, rename: name });
  const plane = useRef<HTMLDivElement>(null);
  /* the document as it is drawn now, and what changes it, for a gesture that goes on while somebody else changes it */
  const drawnNow = useRef<{
    doc: DeepReadonly<CascadingDocument>;
    run: (operation: (doc: CascadingDocument) => string, typing?: boolean) => void;
    placeOf: (x: number, y: number) => Point;
  } | null>(null);
  /* the dependency that is being drawn, from an element to the pointer */
  const [band, drawBand] = useState<string | null>(null);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('e.')
        ? {
            by: (doc, dx, dy) => {
              moveElement(doc, Number(element.slice(2)), dx, dy);
            },
          }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.cdg-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  const looked = (): void => {
    if (!shared) {
      return;
    }
    requestAnimationFrame(() => {
      const surface = plane.current?.closest<HTMLElement>('.surf');
      const view = surface && middleOf(surface);
      if (view) {
        together?.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);
  /* what is wrong with the graph is listed in the Problems window while it shows */
  const findings: Finding[] = doc ? findingsOf(doc) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: 'warning',
        message: finding.message,
        select: () => {
          pick(finding.element);
        },
      })),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  const no = locked ? 'The cascading dependency graph cannot be changed.' : null;
  const run = (operation: (doc: CascadingDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
      typing,
    );
  };
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Element Here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addElementAt(d, place), true);
      },
    },
    ...offered(),
  ];
  if (!doc?.elements.length) {
    return { stop: 0 as const, host, up, everything };
  }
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
  const others = shared?.others ?? [];
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    locked,
    up,
    together,
    doc,
    shared,
    renaming,
    rename,
    renamingNow,
    plane,
    band,
    refused,
    refuse,
    relating,
    held,
    selecting,
    looked,
    run,
    everything,
    boxes,
    lines,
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
    others,
  };
}
