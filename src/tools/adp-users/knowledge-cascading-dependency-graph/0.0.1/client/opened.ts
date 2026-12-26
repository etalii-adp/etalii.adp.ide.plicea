import type { ToolHost, Item, HeldSelect, KeyScope, Collaborator } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Placed, Line } from './layout';
import {
  type Shown,
  choice,
  type DeepReadonly,
  removes,
  slid,
  typed,
  type Choice,
  type PropField,
  type Sheets,
  toolBy,
  type Tool,
  type Point,
  type MenuEntry,
  type Presence,
  type Doing,
  relationWays,
  useLive,
  RELATION,
  useHeldSelect,
  selectingOf,
  showMiddle,
  middleOf,
  onPlane,
  KEYS,
  canvasKeys,
  take,
  follow,
  still,
  thingAt,
  addsToSelection,
} from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import type { CascadingDocument, CascadingRoute, CascadingState } from '../document';
import {
  addDependency,
  addElement,
  addElementAt,
  attached,
  elementAt,
  elementsOf,
  placeForNew,
  removeElements,
  rename,
  setCritical,
  setKnockout,
  setRoute,
  setWarning,
  turn,
  whyNotDependency,
  moveElement,
  idOfElement,
  elementOfId,
  type Finding,
  findingsOf,
  toggleCritical,
  addRight,
  addBelow,
  rename as renameElement,
  BOX,
  addDependencyToNew,
} from './operations';
import { cascade, STATES, whySaid, type Cascaded } from './cascade';
import { LEAST, MOST, ROUTES, STRAIGHT } from '../disk/values';
import { laidOut, across } from './layout';
import { useState, useEffect, useRef, useLayoutEffect } from 'preact/hooks';

/* a tick of the Properties */
const ticked = (value: boolean, set: (on: boolean) => void, locked: boolean): PropField => ({
  field: value ? 'true' : '',
  tick: true,
  lock: locked,
  set: on => {
    set(!!on);
  },
});

/* what each route of a dependency's line is called */
const ROUTE_NAMES: Record<CascadingRoute, string> = {
  straight: 'Straight',
  curve: 'Curve',
  angled: 'Angled',
  rounded: 'Rounded',
};

/* the row of the route of the lines of some dependencies: their route where they have one, none where they differ */
function routeRow(
  doc: DeepReadonly<CascadingDocument>,
  places: number[],
  change: Sheets<CascadingDocument>['change'],
  locked: boolean,
): PropField {
  const routes = new Set(places.map(at => doc.dependencies[at]?.route ?? STRAIGHT));
  return choice(
    routes.size === 1 ? [...routes][0] : '',
    ROUTES.map(route => [route, ROUTE_NAMES[route]] as const),
    value => void change(doc => void setRoute(doc, places, value as CascadingRoute)),
    locked,
  );
}

/* the warning threshold an element gets when a warning is turned on: halfway between its knockout threshold and all
   of its inputs healthy */
const warningFor = (knockout: number): number => Math.round((knockout + 100) / 2);

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Cascading,
}: {
  Cascading: (props: Shown<CascadingDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<CascadingDocument>({
      View: given =>
        Cascading({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: () => ({ elements: [], dependencies: [] }),
      offers: [
        {
          title: 'Cascading dependency graph',
          entries: [{ id: 'element', label: 'Element', icon: 'cascade', colour: 'red' }],
        },
      ],
      ways: WAYS,
      selection: {
        all: doc => elementsOf(doc),
        remove: (doc, elements) => void removeElements(doc, elements),
        /* the route of the lines of the dependencies among what is selected */
        several: (doc, elements, { change, locked }) => {
          const places = elements.filter(one => one.startsWith('d.')).map(one => Number(one.slice(2)));
          return places.length
            ? [
                [
                  `Line${places.length === 1 ? '' : `s of ${places.length} dependencies`}`,
                  [['Route', routeRow(doc, places, change, locked)]],
                ],
              ]
            : [];
        },
      },
      /* What is dropped goes where it was dropped, its middle at the point. Otherwise it goes to the right of the element
       that is marked, and under every element where none is. */
      add: (doc, { at, picked }) => {
        if (at) {
          return addElementAt(doc, placeAt(doc, at));
        }
        const marked = picked?.startsWith('e.') ? Number(picked.slice(2)) : undefined;
        const place = placeForNew(doc, marked);
        return addElement(doc, place.x, place.y);
      },
      sheet: (doc, element, sheets: Sheets<CascadingDocument>) => {
        const { change, locked } = sheets;
        const [what, place] = element.split('.');
        const at = Number(place);
        const named = (id: string): string => doc.elements[elementAt(doc, id)]?.name ?? `${id} (no such element)`;
        if (what === 'd') {
          const dependency = doc.dependencies[at];
          if (!dependency) {
            return null;
          }
          return {
            icon: 'relation',
            title: `${named(dependency.from)} → ${named(dependency.to)}`,
            subtitle: 'Dependency',
            groups: [
              [
                'Dependency',
                [
                  ['Input', named(dependency.from)],
                  ['Depends on it', named(dependency.to)],
                  ['In', sheets.item.name],
                ],
              ],
              ['Line', [['Route', routeRow(doc, [at], change, locked)]]],
              !locked && [
                'Change',
                [
                  ['', { action: 'Turn round', icon: 'relation', run: () => void change(doc => void turn(doc, at)) }],
                  [
                    '',
                    {
                      action: 'Remove dependency',
                      icon: 'x',
                      run: () => void change(doc => void removeElements(doc, [element]), ''),
                    },
                  ],
                ],
              ],
            ],
          };
        }
        const node = doc.elements[at];
        if (what !== 'e' || !node) {
          return null;
        }
        const worked = cascade(doc).get(node.id) ?? { state: 'green' as const, inputs: 0, red: 0 };
        const others = doc.elements.flatMap((other, place) =>
          place !== at && elementAt(doc, other.id) === place ? [[other.id, other.name] as Choice] : [],
        );
        const inputs = doc.dependencies.filter(one => one.to === node.id).map(one => one.from);
        const dependents = doc.dependencies.filter(one => one.from === node.id).map(one => one.to);
        const going = attached(doc, at).length;
        return {
          icon: 'cascade',
          colour: STATES[worked.state].colour,
          title: node.name,
          subtitle: `${STATES[worked.state].label}${node.critical ? ', critical' : ''}`,
          groups: [
            [
              'Element',
              [
                ['Name', typed(node.name, name => void change(doc => void rename(doc, at, name)), locked)],
                ['State', `${STATES[worked.state].label}: ${whySaid(node, worked)}`],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Cascade',
              [
                ['Critical', ticked(!!node.critical, on => void change(doc => void setCritical(doc, at, on)), locked)],
                [
                  'Knockout threshold',
                  slid(
                    node.knockout,
                    LEAST,
                    MOST,
                    1,
                    value => void change(doc => void setKnockout(doc, at, value)),
                    locked,
                  ),
                ],
                [
                  'Warning',
                  ticked(
                    node.warning !== undefined,
                    on =>
                      void change(doc => void setWarning(doc, at, on ? warningFor(doc.elements[at].knockout) : null)),
                    locked,
                  ),
                ],
                node.warning !== undefined
                  ? [
                      'Warning threshold',
                      slid(
                        node.warning,
                        LEAST,
                        MOST,
                        1,
                        value => void change(doc => void setWarning(doc, at, value)),
                        locked,
                      ),
                    ]
                  : ['Warning threshold', 'None'],
              ],
            ],
            [
              'Dependencies',
              [
                [
                  'Inputs',
                  {
                    many: others.filter(([id]) => inputs.includes(id)),
                    options: others.filter(([id]) => !inputs.includes(id) && !whyNotDependency(doc, id, node.id)),
                    add: id => void change(doc => void addDependency(doc, elementAt(doc, id), at)),
                    remove: id =>
                      void change(doc => {
                        doc.dependencies = doc.dependencies.filter(one => !(one.from === id && one.to === node.id));
                      }),
                    lock: locked,
                  },
                ],
                [
                  'Depended on by',
                  {
                    many: others.filter(([id]) => dependents.includes(id)),
                    options: others.filter(([id]) => !dependents.includes(id) && !whyNotDependency(doc, node.id, id)),
                    add: id => void change(doc => void addDependency(doc, at, elementAt(doc, id))),
                    remove: id =>
                      void change(doc => {
                        doc.dependencies = doc.dependencies.filter(one => !(one.from === node.id && one.to === id));
                      }),
                    lock: locked,
                  },
                ],
              ],
            ],
            removes(
              going ? `element and its ${going === 1 ? 'dependency' : `${going} dependencies`}` : 'element',
              () => void change(doc => void removeElements(doc, [element]), ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* where the document places a point of the graph as it shows */
export const placeAt = (doc: DeepReadonly<CascadingDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: Math.round(at.y - moved.y) };
};

/* what a cascading dependency graph asks of a collaboration, for the document it shows (spec 102) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the ways to work on the graph: select and move, or draw the dependencies between its elements */
export const WAYS = relationWays(
  'Click an element or a dependency to select it, Shift-click to add to the selection, drag over the empty graph to select with a frame, and drag what is selected to move it',
  'Drag from one element to another to make the second depend on the first; let go on the empty graph to make the element that depends on it there',
);

/* how far an arrow key moves an element */
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const colourOf = (state: CascadingState): string => `var(--${STATES[state].colour})`;

export const GREEN: Cascaded = { state: 'green', inputs: 0, red: 0 };

/* what Cascading is drawn with (useCascading) */
export type DrawnCascading =
  | {
      stop: 0;
      host: ToolHost;
      up: (() => void) | undefined;
      everything: (place: Point) => MenuEntry[];
    }
  | {
      stop: 1;
      host: ToolHost;
      item: Item;
      pick: (element: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<CascadingDocument>;
      shared: Presence | null;
      renaming: string | null;
      rename: Dispatch<StateUpdater<string | null>>;
      renamingNow: RefObject<string | null>;
      plane: RefObject<HTMLDivElement | null>;
      band: string | null;
      refused: string | null;
      refuse: Dispatch<StateUpdater<string | null>>;
      relating: boolean;
      held: HeldSelect;
      selecting: {
        ids: readonly string[];
        on: (element: string) => boolean;
        press: (element: string) => (event: PointerEvent) => void;
        band: (elements: readonly string[], adds: boolean) => void;
        key: (event: KeyboardEvent) => boolean;
      };
      looked: () => void;
      run: (operation: (doc: CascadingDocument) => string, typing?: boolean) => void;
      everything: (place: Point) => MenuEntry[];
      boxes: Placed[];
      lines: Array<Line | null>;
      width: number;
      height: number;
      stateOf: (id: string) => Cascaded;
      placeOf: (x: number, y: number) => Point;
      findingOf: Map<string, Finding>;
      actions: (element: string) => MenuEntry[];
      typed: (element: string, text: string) => void;
      keys: KeyScope;
      connect: (event: PointerEvent, at: number, out: boolean) => void;
      pressElement: (at: number) => (event: PointerEvent) => void;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      others: readonly Collaborator[];
    };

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
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  const marked = useRef<{ id?: string; doc?: object }>({});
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
  const markedNow = doc && selecting.ids.length === 1 ? idOfElement(doc, selecting.ids[0]) : undefined;
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  useLayoutEffect(() => {
    if (!shared || !doc) {
      return;
    }
    const was = marked.current;
    marked.current = { id: markedNow, doc };
    if (!was.id || was.doc === doc || markedNow === was.id) {
      return;
    }
    const element = elementOfId(doc, was.id);
    if (element && element !== picked) {
      marked.current = { id: was.id, doc };
      pick(element);
    }
  });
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
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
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
    const box = boxes[at];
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
        const target = thingAt(surface, now.clientX, now.clientY, 'data-element');
        if (target === String(at)) {
          refuse('An element cannot depend on itself.');
          return;
        }
        refuse(null);
        if (target === null) {
          const point = placeOf(now.clientX, now.clientY);
          run(d => addDependencyToNew(d, at, out, point), true);
          return;
        }
        const other = Number(target);
        const [from, to] = out ? [at, other] : [other, at];
        run(d => addDependency(d, from, to) || picked);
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
      const box = boxes[Number(element.slice(2))];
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
