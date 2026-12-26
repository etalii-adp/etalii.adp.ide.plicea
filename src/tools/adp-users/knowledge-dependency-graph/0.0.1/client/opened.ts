import type { ToolHost, Item, HeldSelect, KeyScope, Collaborator } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Placed, Curve } from './layout';
import {
  type Shown,
  choice,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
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
import type { DependencyDocument, DependencyState } from '../document';
import {
  addDependency,
  addNode,
  addNodeAt,
  attached,
  current,
  elementsOf,
  nodeOf,
  placeForNew,
  removeElements,
  STATES,
  turn,
  upgrade,
  whyNotDependency,
  BOX,
  moveNode,
  idOfElement,
  elementOfId,
  type Finding,
  findingsOf,
  addRight,
  addBelow,
  relabel,
  ROW,
  addDependencyToNew,
} from './operations';
import { laidOut, across } from './layout';
import { useState, useEffect, useRef, useLayoutEffect } from 'preact/hooks';

/* how the document is changed */
type Change = Sheets<DependencyDocument>['change'];

/* a change of a graph that is one from before is a change of the one of now it is */
const upgrading =
  (change: Change): Change =>
  (by, pick) =>
    change(doc => {
      upgrade(doc);
      by(doc);
    }, pick);

/* the document as it shows: the one of now */
const shownOf = (doc: DeepReadonly<DependencyDocument>): DeepReadonly<DependencyDocument> =>
  current(doc) as DeepReadonly<DependencyDocument>;

/* a number typed in a field: a number this graph can place a node at, or nothing */
const numberOf = (text: string, whole: boolean): number | undefined => {
  const value = text.trim();
  if (!(whole ? /^[+-]?[0-9]+$/ : /^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$/).test(value)) {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number) && (!whole || Number.isSafeInteger(number)) ? number : undefined;
};

/* a number as the Properties show it: with four decimals at most */
const shown = (value: number): string => String(Math.round(value * 10_000) / 10_000);

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  Dependencies,
}: {
  Dependencies: (props: Shown<DependencyDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<DependencyDocument>({
      View: given =>
        Dependencies({
          ...given,
          doc: given.doc && shownOf(given.doc),
          change: upgrading(given.change),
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
      empty: () => ({ elements: [], relations: [] }),
      offers: [
        { title: 'Dependency graph', entries: [{ id: 'node', label: 'Node', icon: 'depgraph', colour: 'teal' }] },
      ],
      ways: WAYS,
      /* several can be selected: everything by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => elementsOf(shownOf(doc)),
        remove: (doc, elements) => void removeElements(upgrade(doc), elements),
      },
      /* What is dropped goes where it was dropped: its left edge at the point, on the row nearest it. Otherwise it goes
       240 to the right of the node that is marked, and under every node where none is. */
      add: (raw, { at, picked }) => {
        const doc = upgrade(raw);
        if (at) {
          return addNodeAt(doc, placeAt(doc, at));
        }
        const marked = picked?.startsWith('n.') ? Number(picked.slice(2)) : undefined;
        const place = placeForNew(doc, marked);
        return addNode(doc, place.x, place.row);
      },
      sheet: (raw, element, rawSheets) => {
        const doc = shownOf(raw);
        const sheets: Sheets<DependencyDocument> = { ...rawSheets, change: upgrading(rawSheets.change) };
        const { change, locked } = sheets;
        const [what, place] = element.split('.');
        const at = Number(place);
        const named = (id: string): string => doc.elements[nodeOf(doc, id)]?.label ?? `${id} (no such node)`;
        if (what === 'd') {
          const relation = doc.relations[at];
          if (!relation) {
            return null;
          }
          return {
            icon: 'relation',
            title: `${named(relation.from)} → ${named(relation.to)}`,
            subtitle: 'Dependency',
            groups: [
              [
                'Dependency',
                [
                  [
                    'Label',
                    typed(
                      relation.label ?? '',
                      label =>
                        void change(doc => {
                          if (label.trim()) {
                            doc.relations[at].label = label.trim();
                          } else {
                            delete doc.relations[at].label;
                          }
                        }),
                      locked,
                    ),
                  ],
                  ['Depends', named(relation.from)],
                  ['Depends on', named(relation.to)],
                  ['In', sheets.item.name],
                ],
              ],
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
        if (what !== 'n' || !node) {
          return null;
        }
        const others = doc.elements.flatMap((other, place) =>
          place !== at && nodeOf(doc, other.id) === place ? [[other.id, other.label] as Choice] : [],
        );
        const dependsOn = doc.relations.filter(relation => relation.from === node.id).map(relation => relation.to);
        const dependedOnBy = doc.relations.filter(relation => relation.to === node.id).map(relation => relation.from);
        const going = attached(doc, at).length;
        return {
          icon: 'depgraph',
          title: node.label,
          subtitle: STATES[node.state ?? 'todo']?.label ?? 'Node',
          groups: [
            [
              'Node',
              [
                [
                  'Label',
                  typed(
                    node.label,
                    label => void change(doc => void (doc.elements[at].label = label.trim() || 'New node')),
                    locked,
                  ),
                ],
                [
                  'State',
                  choice(
                    node.state ?? 'todo',
                    Object.entries(STATES).map(([state, said]): Choice => [state, said.label]),
                    state => void change(doc => void (doc.elements[at].state = state as DependencyState)),
                    locked,
                  ),
                ],
                [
                  'Owner',
                  typed(
                    node.owner ?? '',
                    owner =>
                      void change(doc => {
                        if (owner.trim()) {
                          doc.elements[at].owner = owner.trim();
                        } else {
                          delete doc.elements[at].owner;
                        }
                      }),
                    locked,
                  ),
                ],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Placement',
              [
                [
                  'X',
                  typed(
                    shown(node.x),
                    text => {
                      const x = numberOf(text, false);
                      if (x !== undefined) {
                        void change(doc => void (doc.elements[at].x = x));
                      }
                    },
                    locked,
                  ),
                ],
                [
                  'Row',
                  typed(
                    String(node.row),
                    text => {
                      const row = numberOf(text, true);
                      if (row !== undefined) {
                        void change(doc => void (doc.elements[at].row = row));
                      }
                    },
                    locked,
                  ),
                ],
              ],
            ],
            [
              'Dependencies',
              [
                [
                  'Depends on',
                  {
                    many: others.filter(([id]) => dependsOn.includes(id)),
                    options: others.filter(([id]) => !dependsOn.includes(id) && !whyNotDependency(doc, node.id, id)),
                    add: id => void change(doc => void addDependency(doc, at, nodeOf(doc, id))),
                    remove: id =>
                      void change(doc => {
                        doc.relations = doc.relations.filter(
                          relation => !(relation.from === node.id && relation.to === id),
                        );
                      }),
                    lock: locked,
                  },
                ],
                [
                  'Depended on by',
                  {
                    many: others.filter(([id]) => dependedOnBy.includes(id)),
                    options: others.filter(([id]) => !dependedOnBy.includes(id) && !whyNotDependency(doc, id, node.id)),
                    add: id => void change(doc => void addDependency(doc, nodeOf(doc, id), at)),
                    remove: id =>
                      void change(doc => {
                        doc.relations = doc.relations.filter(
                          relation => !(relation.from === id && relation.to === node.id),
                        );
                      }),
                    lock: locked,
                  },
                ],
              ],
            ],
            host.properties.leads(node.link, sheets, (doc, link) => void (doc.elements[at].link = link)),
            removes(
              going ? `node and its ${going === 1 ? 'dependency' : `${going} dependencies`}` : 'node',
              () => void change(doc => void removeElements(doc, [element]), ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* where the document places a point of the graph as it shows */
export const placeAt = (doc: DeepReadonly<DependencyDocument>, at: Point): Point => {
  const { moved } = laidOut(doc);
  return { x: Math.round(at.x - moved.x), y: at.y - moved.y - BOX.height / 2 };
};

/* what a dependency graph asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the ways to work on a dependency graph: select and move, or draw the dependencies between its nodes */
export const WAYS = relationWays(
  'Click a node or a dependency to select it, Shift-click to add to the selection, drag over the empty graph to select with a frame, and drag what is selected to move it',
  'Drag from one node to another to make the first depend on the second; let go on the empty graph to make the node it depends on there',
);

/* how far an arrow key moves a node: across, and by rows */
export const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/* how far a node is, where it says so in a way the tool knows, and the colour of that */
export const stateOf = (state: string | undefined): DependencyState =>
  state !== undefined && Object.hasOwn(STATES, state) ? (state as DependencyState) : 'todo';

export const colourOf = (state: string | undefined): string => `var(--${STATES[stateOf(state)].colour})`;

/* what Dependencies is drawn with (useDependencies) */
export type DrawnDependencies =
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
      named: (link: string | undefined) => Item | undefined;
      open: (item: Item, element?: string) => void;
      locked: boolean;
      up: (() => void) | undefined;
      together: Together | undefined;
      doc: DeepReadonly<DependencyDocument>;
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
      everything: (place: Point) => MenuEntry[];
      boxes: Placed[];
      curves: Array<Curve | null>;
      width: number;
      height: number;
      placeOf: (x: number, y: number) => Point;
      findingOf: Map<string, Finding>;
      actions: (element: string) => MenuEntry[];
      typed: (element: string, text: string) => void;
      keys: KeyScope;
      connect: (event: PointerEvent, at: number, right: boolean) => void;
      pressNode: (at: number) => (event: PointerEvent) => void;
      boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
      others: readonly Collaborator[];
    };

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
  const marked = useRef<{ id?: string; doc?: object }>({});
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
  const markedNow = doc && selecting.ids.length === 1 ? idOfElement(doc, selecting.ids[0]) : undefined;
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
