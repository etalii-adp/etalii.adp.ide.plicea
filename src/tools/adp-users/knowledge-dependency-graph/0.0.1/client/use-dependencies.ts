/* What an open dependency graph shows and does, kept while it is open. */
import {
  KEYS,
  type Marked,
  type MenuEntry,
  type Point,
  RELATION,
  type Shown,
  addsToSelection,
  canvasKeys,
  follow,
  idsOf,
  markKept,
  middleOf,
  onPlane,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  useLive,
} from '../../../../../core/client/common/tool/kit';
import type { DependencyDocument } from '../document';
import { ARROWS, type Together, WAYS } from './opened';
import type { DrawnDependencies } from './drawn-dependencies';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  BOX,
  type Finding,
  ROW,
  addBelow,
  addDependency,
  addDependencyToNew,
  addNodeAt,
  addRight,
  attached,
  elementOfId,
  findingsOf,
  idOfElement,
  moveNode,
  relabel,
  removeElements,
  turn,
} from './operations';
import { across, laidOut } from './layout';

/* what Dependencies shows and what its events do, worked out before it is drawn; ${tag} says which of its returns it reached */
export function useDependencies({
  host,
  item,
  doc: kept,
  picked,
  pick,
  named,
  open,
  locked,
  change,
  up,
  way,
  choose,
  together,
}: Shown<DependencyDocument> & { together?: Together }): DrawnDependencies {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [doc, live] = useLive<DependencyDocument>(kept);
  /* drawn again whenever what the others are doing changed */
  const [, again] = useState(0);
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together?.presence() ?? null;
  /* the node or dependency whose label is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a label is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<Marked<NonNullable<typeof doc>>>({});
  /* the dependency that is being drawn, from a node to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  /* what a drag that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected, and how it is moved: a node across and onto a row, and a dependency with its nodes */
  const selecting = selectingOf(
    { picked, pick, change, locked },
    element =>
      element.startsWith('n.')
        ? {
            by: (doc, dx, dy) => {
              moveNode(doc, Number(element.slice(2)), dx, dy);
            },
          }
        : undefined,
    { held, live },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.km-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the graph is shared */
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  /* what is marked stays marked where another's change gave it another place, as a node taken away before it */
  useLayoutEffect(() => {
    if (!shared || !doc) {
      return;
    }
    const now = markKept(marked.current, doc, picked, {
      idAt: (of, at) => (idsOf(at).length === 1 ? idOfElement(of, idsOf(at)[0]) : undefined),
      placeOf: elementOfId,
    });
    marked.current = now.marked;
    if (now.pick) {
      pick(now.pick);
    }
  });
  /* following another: the place it looks at comes to the middle of this page's surface */
  const followed = shared?.following?.view;
  useLayoutEffect(() => {
    const surface = plane.current?.closest<HTMLElement>('.surf');
    if (followed && surface) {
      showMiddle(surface, item.id, followed);
    }
  }, [followed?.x, followed?.y]);
  /* where this page looks, told to the others once the surface was moved or zoomed */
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
  /* what is wrong with the graph is listed in the Problems window while it shows, and picking one there selects what
     it is about */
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
  const no = locked ? 'The dependency graph cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: DependencyDocument) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      doc => void (next = operation(doc)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
  };
  /* the entry Collaborate, where the page offers it */
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* what can be done on the canvas beside the nodes, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Node Here',
      icon: 'plus',
      disabled: no,
      action: () => {
        run(d => addNodeAt(d, place), true);
      },
    },
    ...offered(),
  ];
  if (!doc?.elements.length) {
    return { stop: 0 as const, host, up, everything };
  }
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
    const box = boxes[at];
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
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === String(at)) {
          refuse('A node cannot depend on itself.');
          return;
        }
        refuse(null);
        if (target === null) {
          const point = placeOf(now.clientX, now.clientY);
          run(d => addDependencyToNew(d, at, right, point), true);
          return;
        }
        const other = Number(target);
        const [from, to] = right ? [at, other] : [other, at];
        run(d => addDependency(d, from, to) || picked);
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
      const box = boxes[Number(element.slice(2))];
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
  const others = shared?.others ?? [];
  return {
    stop: 1 as const,
    host,
    item,
    pick,
    named,
    open,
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
    everything,
    boxes,
    curves,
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
    others,
  };
}
