/* What Agent Behavior Modelling is made of beside what it draws (opened.tsx): the Toolbox, which offers the eleven kinds
   of node by their family, the ways to work (Select, and Relation to move a node under another by a line drawn from the
   new parent), where a node dropped from the Toolbox goes, the Properties of a node, its context menu and keys, and the
   drag that moves a row and reorders it. Every change is an edit of the Markdown file (format/edit.ts) through the
   editor of the page, one step of Undo; a drag and Arrange change the registration beside it too, both files as one
   step (format/arrange.ts). The tree is drawn as the standalone IDE draws it (format/layout.ts). */
import type { Collaborator, HeldSelect, KeyScope } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import { h, type ComponentChildren, type VNode } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  $,
  addsToSelection,
  canvasKeys,
  choice,
  follow,
  KEYS,
  middleOf,
  onPlane,
  RELATION,
  relationWays,
  removes,
  selectingOf,
  showMiddle,
  slug,
  still,
  take,
  thingAt,
  toolBy,
  typed,
  useHeldSelect,
  type Adding,
  type PropRow,
  type Choice,
  type DeepReadonly,
  type Doing,
  type Item,
  type MenuEntry,
  type Point,
  type Presence,
  type PropSheet,
  type Sheets,
  type Shown,
  type Tool,
  type ToolboxGroup,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { arrange, dropNode, type Arranged } from '../format/arrange';
import {
  findingsOf,
  keywordOfNode,
  readBehavior,
  takesAnotherChild,
  type AbmNode,
  type Behavior,
  type Finding,
} from '../format/body';
import {
  addNode,
  kindsFor,
  moveAmong,
  moveNode,
  removeNode,
  setAttempts,
  setKind,
  setLabel,
  setNotes,
  whyNotUnder,
  type Edited,
} from '../format/edit';
import { counted, familyOf, KINDS, kindOf, type Family } from '../format/kinds';
import { arranged, dropOf, drawnAfter, NODE, subtreeOf, type Corner } from '../format/layout';
import { readRegistration, registrationPath } from '../format/registration';
import { newEmptyFile } from '../disk/starter';
import type { AbmBox } from '../document';
import { kind } from '../tool';
import { present } from '../../../../../core/platform/present';

/* the room around the tree on its plane */
export const MARGIN = 40;

/* what a family of node is called, and the colour it is drawn in, as the standalone IDE colours it */
export const FAMILIES: Readonly<Record<Family, { label: string; colour: string }>> = {
  composite: { label: 'Composites', colour: 'green' },
  decorator: { label: 'Wrappers', colour: 'yellow' },
  leaf: { label: 'Leaves', colour: 'blue' },
};
const FAMILY_COLOURS: Partial<Record<string, string>> = { composite: 'green', decorator: 'yellow' };
/* the colour a node is filled with: composites green, wrappers yellow, a Check blue, a Do grey, an Ask the user and a
   Delegate teal */
export const colourOf = (kind: string): string =>
  FAMILY_COLOURS[familyOf(kind)] ?? (kind === 'check' ? 'blue' : kind === 'action' ? 'muted' : 'teal');

/* the element of a node, as the page names what is selected */
export const elementOf = (id: string): string => `n.${id}`;
export const nodeIdOf = (element: string): string | undefined =>
  element.startsWith('n.') ? element.slice(2) : undefined;

/* the Toolbox: the eleven kinds of node, by their family */
export const OFFERS: readonly ToolboxGroup[] = (Object.keys(FAMILIES) as Family[]).map(family => ({
  title: FAMILIES[family].label,
  entries: KINDS.filter(one => one.family === family).map(one => ({
    id: one.id,
    label: one.menu,
    icon: one.icon,
    colour: colourOf(one.id),
  })),
}));

/* the ways to work on a behavior model: select and drag, or draw a line from a node to another to move the second under
   the first */
export const WAYS = relationWays(
  'Click a node to select it, Shift-click to add to the selection, drag over the empty diagram to select with a frame, and drag a node to move its row or to put it at another place among its siblings',
  'Drag from a node to another to move the second, with everything beneath it, under the first as its last child',
);

/* what the refusal of a drop from the Toolbox says, as the definition words it */
export const NO_PLACE =
  'Drop the node below the node it belongs under: a Do in order, a Try in order, a Do together, or a Retry, Repeat until, Only while or Ask approval before that has no child yet.';

/* ---- the tree as it is drawn --------------------------------------------------------------------------------------- */

export interface Placed {
  node: AbmNode;
  x: number;
  y: number;
}
export interface Laid {
  boxes: Placed[];
  byId: Map<string, Placed>;
  /* the lines from each parent to its children, at right angles, by the child */
  joints: Array<{ d: string; child: string }>;
  width: number;
  height: number;
}

/* the line from a parent's bottom middle to a child's top middle, at right angles */
export const jointOf = (parent: Corner, child: Corner): string => {
  const [from, to] = [parent.x + NODE.width / 2, child.x + NODE.width / 2];
  const bar = (parent.y + NODE.height + child.y) / 2;
  return `M${from.toFixed(1)} ${(parent.y + NODE.height).toFixed(1)}V${bar.toFixed(1)}H${to.toFixed(1)}V${(child.y - 1).toFixed(1)}`;
};

/* every node where it is drawn, moved by the offsets a drag gives, on a plane with room around it */
export function laidOut(
  behavior: Behavior,
  stored: ReadonlyMap<string, Corner>,
  offsets?: ReadonlyMap<string, { dx: number; dy: number }>,
): Laid {
  const corners = arranged(behavior, stored);
  const top = Math.min(0, ...[...corners.values()].map(corner => corner.y));
  const boxes: Placed[] = behavior.nodes.map(node => {
    const corner = present(corners.get(node.id), 'corners.get(node.id)');
    const offset = offsets?.get(node.id);
    return {
      node,
      x: corner.x + MARGIN + (offset?.dx ?? 0),
      y: corner.y - top + MARGIN + (offset?.dy ?? 0),
    };
  });
  return laidOf(boxes);
}

/* nodes that have their places, with the lines between them and the plane they need */
function laidOf(boxes: Placed[]): Laid {
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  const joints = boxes.flatMap(box =>
    box.node.parent
      ? [{ d: jointOf(present(byId.get(box.node.parent), 'byId.get(box.node.parent)'), box), child: box.node.id }]
      : [],
  );
  return {
    boxes,
    byId,
    joints,
    width: Math.max(NODE.width, ...boxes.map(box => box.x + NODE.width)) + MARGIN,
    height: Math.max(NODE.height, ...boxes.map(box => box.y + NODE.height)) + MARGIN,
  };
}

/* the plane's point as the layout has it, without the room around the tree */
const toCorner = (behavior: Behavior, stored: ReadonlyMap<string, Corner>, point: Point): Point => {
  const corners = arranged(behavior, stored);
  const top = Math.min(0, ...[...corners.values()].map(corner => corner.y));
  return { x: point.x - MARGIN, y: point.y - MARGIN + top };
};

/* Where a node dropped from the Toolbox at a point goes, as the definition places it (underNearestAbove): under the
   node above the point that can take another child and is nearest by |x - cx| + 2 (y - cy), before the first of its
   children whose middle is right of the point. An empty tree takes it as its root; a drop with nothing above it is
   refused. */
export function placeOfDrop(
  behavior: Behavior,
  stored: ReadonlyMap<string, Corner>,
  point: Point,
): { parent: string | undefined; index: number } | null {
  if (!behavior.nodes.length) {
    return { parent: undefined, index: 0 };
  }
  const at = toCorner(behavior, stored, point);
  const corners = arranged(behavior, stored);
  const middle = (id: string): Point => {
    const corner = present(corners.get(id), 'corners.get(id)');
    return { x: corner.x + NODE.width / 2, y: corner.y + NODE.height / 2 };
  };
  let best: AbmNode | undefined;
  let rank = Infinity;
  for (const node of behavior.nodes) {
    const centre = middle(node.id);
    if (!takesAnotherChild(node) || centre.y >= at.y) {
      continue;
    }
    const ranked = Math.abs(at.x - centre.x) + 2 * (at.y - centre.y);
    if (ranked < rank) {
      [best, rank] = [node, ranked];
    }
  }
  if (!best) {
    return null;
  }
  return { parent: best.id, index: best.children.filter(child => middle(child).x < at.x).length };
}

/* ---- the editor of the page ------------------------------------------------------------------------------------- */

/* the name the file of an item has in its folder, and the registration beside it */
export const fileOf = (item: Item): string => item.file ?? slug(item.name) + kind.stored;

/* the registration of an item as the page has it: its text, undefined while it is on its way, and its version */
export function registrationOf(
  host: ToolHost,
  item: Item,
): { text: string | undefined; version: string; arriving: boolean; path: string } {
  const path = registrationPath(fileOf(item));
  if (!item.parent) {
    return { text: undefined, version: '', arriving: false, path };
  }
  const file = host.hierarchy.file(item.parent, path, true);
  if (file === undefined) {
    return { text: undefined, version: '', arriving: true, path };
  }
  return {
    text: file.notText ? undefined : file.text,
    version: file.notText ? '' : file.version,
    arriving: false,
    path,
  };
}

/* the node an element names, in a document */
const nodeIn = (box: DeepReadonly<AbmBox>, element: string): { behavior: Behavior; node: AbmNode } | undefined => {
  const id = nodeIdOf(element);
  const behavior = readBehavior(box.text);
  const node = id ? behavior.byId.get(id) : undefined;
  return node ? { behavior, node } : undefined;
};

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({ AbmDiagram }: { AbmDiagram: (props: AbmShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<AbmBox>({
      text: true,
      View: given =>
        AbmDiagram({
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
      empty: () => ({ text: newEmptyFile('Agent') }),
      onto: 'the behavior model',
      offers: OFFERS,
      ways: WAYS,
      /* every node by Select All, and Delete takes what is selected away, each node with what is beneath it */
      selection: {
        all: box => readBehavior(box.text).nodes.map(node => elementOf(node.id)),
        remove: (box, elements) => void (box.text = removedAll(box.text, elements)),
      },
      add: (box, adding) => addedFrom(host, box, adding),
      sheet: (box, element, sheets) => sheetOf(box, element, sheets),
    }),
  );

/* the text with the nodes of elements taken away, each with what is beneath it: the deepest and latest first, so that
   the places of the others hold */
export function removedAll(text: string, elements: readonly string[]): string {
  const ids = elements.flatMap(element => nodeIdOf(element) ?? []);
  const kept = ids.filter(id => !ids.some(other => other !== id && id.startsWith(other + '.')));
  const order = [...kept].sort((one, other) => other.localeCompare(one, 'en', { numeric: true }));
  let now = text;
  for (const id of order) {
    const removed = removeNode(now, id);
    if (removed.refused === undefined) {
      now = removed.text;
    }
  }
  return now;
}

/* a node dropped from the Toolbox, or added from it without a drop: under the node that is selected where it can take
   another child, and as a root where nothing is selected */
function addedFrom(host: ToolHost, box: AbmBox, { entry, at, item, picked }: Adding): string {
  const behavior = readBehavior(box.text);
  let made: Edited;
  if (at) {
    const stored = readRegistration(registrationOf(host, item).text).layout;
    const place = placeOfDrop(behavior, stored, at);
    if (!place) {
      host.problems.failed(item, NO_PLACE);
      return picked;
    }
    made = addNode(box.text, place.parent, place.index, entry);
  } else {
    const selected = nodeIdOf(picked.split(' ')[0] ?? '');
    const node = selected ? behavior.byId.get(selected) : undefined;
    made = addNode(box.text, node && takesAnotherChild(node) ? node.id : undefined, undefined, entry);
  }
  if (made.refused !== undefined) {
    host.problems.failed(item, made.refused);
    return picked;
  }
  box.text = made.text;
  return elementOf(made.id);
}

/* What the Properties show of a node: its kind, among those that can hold its children, its label, a Retry's attempts,
   its notes and its place, all in one group, Node, as the standalone IDE has them; and its removal. */
function sheetOf(box: DeepReadonly<AbmBox>, element: string, sheets: Sheets<AbmBox>): PropSheet | null {
  const found = nodeIn(box, element);
  if (!found) {
    return null;
  }
  const { node } = found;
  const { change, locked, host, item } = sheets;
  /* an edit of the node, or why it was refused, which the Problems list */
  const edit = (made: (text: string) => Edited): void => {
    const first = made(box.text);
    if (first.refused !== undefined) {
      host.problems.failed(item, first.refused);
      return;
    }
    let landed = element;
    void change(
      draft => {
        const now = made(draft.text);
        if (now.refused === undefined) {
          draft.text = now.text;
          landed = elementOf(now.id);
        }
      },
      () => landed,
    );
  };
  const below = subtreeOf(found.behavior, node.id).length - 1;
  const look = kindOf(node.kind);
  return {
    icon: look.icon,
    colour: colourOf(node.kind),
    title: node.label || keywordOfNode(node),
    subtitle: `${look.menu} · ${FAMILIES[look.family].label.replace(/s$/, '')}`,
    groups: [
      [
        'Node',
        [
          [
            'Kind',
            choice(
              node.kind,
              kindsFor(node).map((one): Choice => [one, kindOf(one).menu]),
              to => {
                edit(text => setKind(text, node.id, to));
              },
              locked,
            ),
          ],
          [
            'Label',
            typed(
              node.label,
              label => {
                edit(text => setLabel(text, node.id, label));
              },
              locked,
            ),
          ],
          ...(node.kind === 'retry'
            ? [
                [
                  'Attempts',
                  typed(
                    String(node.attempts),
                    value => {
                      edit(text => setAttempts(text, node.id, Number(value.trim())));
                    },
                    locked,
                  ),
                ] as PropRow,
              ]
            : []),
          [
            'Notes',
            typed(
              node.notes,
              notes => {
                edit(text => setNotes(text, node.id, notes));
              },
              locked,
              true,
            ),
          ],
          ['Place', node.id],
          ['In', item.name],
        ],
      ],
      removes(
        below ? `node and the ${counted(below, 'node', 'nodes')} beneath it` : 'node',
        () => void change(draft => void (draft.text = removedAll(draft.text, [element])), ''),
        locked,
      ),
    ],
  };
}

/* ---- what the diagram works out and does while it shows: its template (opened.tsx) draws what this answers ------- */

/* what a diagram asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the props the template is drawn with */
export type AbmShown = Shown<AbmBox> & { together?: Together };

/* the field the dialog of notes is typed in, which the template draws */
export type NotesField = (props: { value: string }) => VNode;

/* a node that is dragged: where its row and siblings go, and where the node itself follows the pointer */
export interface Dragging {
  id: string;
  /* the drop as it would be made now */
  offsets: Map<string, { dx: number; dy: number }>;
  /* how far the pointer moved, which the node and what is beneath it follow */
  dx: number;
  dy: number;
}

/* A drop as the files will have it. While a node is dragged it says where the others step aside to, and once the node
   is let go where everything is drawn until both files say so: the page's text and the registration beside it are two
   files that need not arrive in one drawing, and the drop gives nodes other ids. So nothing is worked out twice: the
   nodes are drawn where the files the drop makes draw them, from the first drawing on. */
export interface Landing {
  /* the files the node was dragged on */
  from: { text: string; registration: string | undefined };
  /* the files the drop makes: the page's text, the same where the order stays, and the registration */
  text: string;
  registration: string;
  stored: ReadonlyMap<string, Corner>;
  /* where the drop puts every node, from its place before, where it changes the order */
  places?: ReadonlyMap<string, string>;
}

/* the drop an edit of the registration makes of the files it was made on */
export function landingOf(from: Landing['from'], made: Arranged & { refused?: undefined }): Landing {
  return {
    from,
    text: made.body ?? from.text,
    registration: made.registration,
    stored: readRegistration(made.registration).layout,
    places: made.places,
  };
}

/* whether a drop is still landing in the files as they are now: each is the one of before or the one the drop makes,
   and not yet both the drop's; anything else is another edit, which the diagram shows as the files have it */
export function landingIn(landing: Landing | null, text: string, registration: string | undefined): Landing | null {
  if (!landing) {
    return null;
  }
  const [body, beside] = [text === landing.text, registration === landing.registration];
  const known = (body || text === landing.from.text) && (beside || registration === landing.from.registration);
  return known && !(body && beside) ? landing : null;
}

/* Every node where a drop puts it. The page's text may still be the one of before, whose nodes have the ids of
   before: they are drawn where the drop's own text has them. */
export function laidLanding(behavior: Behavior, text: string, landing: Landing): Laid {
  if (text === landing.text) {
    return laidOut(behavior, landing.stored);
  }
  const lands = laidOut(readBehavior(landing.text), landing.stored);
  return laidOf(
    behavior.nodes.map(node => {
      const at = present(lands.byId.get(landing.places?.get(node.id) ?? node.id), 'lands.byId.get(node.id)');
      return { node, x: at.x, y: at.y };
    }),
  );
}

/* How far a drop moves every node from where it is drawn now, which shows where the node would land while it is still
   dragged. */
export function offsetsOf(
  behavior: Behavior,
  corners: ReadonlyMap<string, Corner>,
  landing: Landing,
): Map<string, { dx: number; dy: number }> {
  const lands = arranged(landing.text === landing.from.text ? behavior : readBehavior(landing.text), landing.stored);
  return new Map(
    behavior.nodes.map(node => {
      const [from, to] = [
        present(corners.get(node.id), 'corners.get(node.id)'),
        present(lands.get(landing.places?.get(node.id) ?? node.id), 'lands.get(node.id)'),
      ];
      return [node.id, { dx: to.x - from.x, dy: to.y - from.y }];
    }),
  );
}

/* the node an arrow key walks to: up to its parent, down to its first child, left or right to its siblings */
export function walked(behavior: Behavior, id: string, key: string): string | undefined {
  const node = behavior.byId.get(id);
  if (!node) {
    return undefined;
  }
  if (key === 'ArrowUp') {
    return node.parent;
  }
  if (key === 'ArrowDown') {
    return node.children[0];
  }
  const siblings = node.parent
    ? present(behavior.byId.get(node.parent), 'behavior.byId.get(node.parent)').children
    : behavior.roots.map(root => root.id);
  return siblings[siblings.indexOf(id) + (key === 'ArrowLeft' ? -1 : 1)];
}

/* what Abm is drawn with (useAbm) */
export interface DrawnAbm {
  behavior: Behavior;
  laid: Laid;
  shared: Presence | null;
  others: readonly Collaborator[];
  renaming: string | null;
  rename: Dispatch<StateUpdater<string | null>>;
  typedIn: (element: string, label: string) => void;
  stopTyping: () => void;
  renamingNow: RefObject<string | null>;
  plane: RefObject<HTMLDivElement | null>;
  band: string | null;
  dragging: Dragging | null;
  refused: string | null;
  clearRefused: () => void;
  relating: boolean;
  held: HeldSelect;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  findingOf: Map<string, Finding>;
  drawnAs: (id: string) => string;
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  everything: () => MenuEntry[];
  pressNode: (id: string) => (event: PointerEvent) => void;
  boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  follow: (id: string | null) => void;
}

/* What the behavior tree of an agent's model shows and does: the tree read from its file, its layout, and the
   changes of each gesture. */
export function useAbm(props: AbmShown, NotesField: NotesField): DrawnAbm {
  const { host, item, doc, picked, pick, locked, change, way, choose, together } = props;
  const text = doc?.text ?? '';
  const behavior = useMemo(() => readBehavior(text), [text]);
  /* the registration beside the file: it keeps the rows that were dragged; once it arrives the diagram is drawn again */
  const registration = registrationOf(host, item);
  useEffect(() => {
    if (!registration.arriving || !item.parent) {
      return;
    }
    const owner = item.parent;
    const stop = host.hierarchy.onArrive(() => {
      if (host.hierarchy.file(owner, registration.path, true) === undefined) {
        return;
      }
      stop();
      host.shell.redraw();
    });
    return stop;
  }, [registration.arriving, item.id]);
  const read = useMemo(() => readRegistration(registration.text), [registration.text]);
  const stored = read.layout;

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
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  const [band, drawBand] = useState<string | null>(null);
  const [dragging, drag] = useState<Dragging | null>(null);
  /* a drop that was let go, drawn where it lands until the files say so */
  const [settled, settle] = useState<Landing | null>(null);
  const landing = landingIn(settled, text, registration.text);
  useEffect(() => {
    if (settled && !landing) {
      settle(null);
    }
  }, [text, registration.text]);
  /* what each node is drawn as, which follows it where a move gives it another id (drawnAfter, format/layout.ts) */
  const drawn = useRef<{ text: string; behavior: Behavior; names: Map<string, string>; next: number } | null>(null);
  const drawnAs = useMemo(() => {
    const was = drawn.current;
    let next = was?.next ?? 0;
    const names = drawnAfter(
      was?.behavior,
      was?.names ?? new Map<string, string>(),
      behavior,
      () => `n${next++}`,
      settled && was?.text === settled.from.text && text === settled.text ? settled.places : undefined,
    );
    drawn.current = { text, behavior, names, next };
    return names;
  }, [behavior]);
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.abm-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the diagram is shared */
  const markedAll = selecting.ids.flatMap(element => nodeIdOf(element) ?? []);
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

  /* what an agent following the tree would trip over, in the Problems while it shows; picking one selects its node */
  const findings: Finding[] = doc ? findingsOf(behavior) : [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: finding.severity === 'info' ? 'info' : finding.severity,
        message: finding.message,
        select: () => {
          pick(finding.node ? elementOf(finding.node) : '');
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
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (finding.node && !findingOf.has(finding.node)) {
      findingOf.set(finding.node, finding);
    }
  }

  const no = locked ? 'The behavior model cannot be changed.' : null;
  /* An edit of the Markdown, one step of Undo, which marks the node it is about; refused, it is said in the Problems.
     Typing starts in what it added where it says so. */
  const run = (made: (text: string) => Edited, typing = false): void => {
    if (locked || !doc) {
      return;
    }
    const first = made(doc.text);
    if (first.refused !== undefined) {
      host.problems.failed(item, first.refused);
      return;
    }
    let landed = '';
    void change(
      draft => {
        const now = made(draft.text);
        if (now.refused === undefined) {
          draft.text = now.text;
          landed = now.id ? elementOf(now.id) : '';
        }
      },
      () => landed,
    ).then(() => {
      if (typing && landed) {
        rename(landed);
      }
    });
  };
  /* An edit of the registration, and of the Markdown where it changes too, saved as one step of Undo. */
  const saveArranged = async (made: Arranged, label: string): Promise<void> => {
    if (made.refused !== undefined) {
      host.problems.failed(item, made.refused);
      return;
    }
    if (!item.parent) {
      host.problems.failed(
        item,
        'Where the rows were dragged to is kept in a file beside the behavior model, which has no folder here.',
      );
      return;
    }
    try {
      await host.hierarchy.saveFiles(
        [
          ...(made.body === undefined
            ? []
            : [{ item, text: made.body, version: host.hierarchy.held(item)?.version ?? '' }]),
          { owner: item.parent, path: registration.path, text: made.registration, version: registration.version },
        ],
        label,
      );
      if (made.id) {
        pick(elementOf(made.id));
      }
    } catch (error) {
      settle(null);
      host.problems.failed(item, `${label} was not saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const arranging = (): MenuEntry => ({
    label: 'Arrange Diagram',
    icon: 'tree',
    disabled:
      no ??
      (!behavior.nodes.length
        ? 'There is nothing to arrange until this behavior model has a node.'
        : !stored.size
          ? 'This behavior model is already arranged.'
          : null),
    action: () => void saveArranged(arrange(text, registration.text), 'Arrange diagram'),
  });
  const offered = (): MenuEntry[] => {
    const entry = together?.offer();
    return entry ? ['-', entry] : [];
  };
  /* a submenu of the eleven kinds, each adding one as made says, disabled where it cannot be added */
  /* the kinds to add, by family; where a key is given, the Do answers it, so that a key adds the commonest node */
  const kindsMenu = (made: (kind: string) => (text: string) => Edited, shortcut?: string): MenuEntry[] =>
    (Object.keys(FAMILIES) as Family[]).flatMap((family, i) => [
      ...(i ? ['-' as const] : []),
      ...KINDS.filter(one => one.family === family).map(one => ({
        label: one.menu,
        icon: one.icon,
        ...(shortcut && one.id === 'action' ? { shortcut } : {}),
        action: () => {
          run(made(one.id), true);
        },
      })),
    ]);
  /* what can be done on the diagram beside its nodes */
  const everything = (): MenuEntry[] => [
    {
      label: behavior.nodes.length ? 'Add Another Root' : 'Add Root',
      icon: 'plus',
      disabled: no,
      submenu: kindsMenu(one => now => addNode(now, undefined, undefined, one)),
    },
    '-',
    arranging(),
    ...offered(),
  ];
  /* asks for the notes of a node in a dialog */
  const editNotes = (node: AbmNode): void => {
    host.shell.dialog('Notes', h(NotesField, { value: node.notes }), 'Save', form => {
      run(now => setNotes(now, node.id, $<HTMLTextAreaElement>('#abm-notes', form).value));
    });
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.dlg #abm-notes')?.focus());
  };
  /* what can be done to a node, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(element)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => void change(draft => void (draft.text = removedAll(draft.text, all)), ''),
        },
        ...offered(),
      ];
    }
    const id = nodeIdOf(element);
    const node = id ? behavior.byId.get(id) : undefined;
    if (!node) {
      return [];
    }
    const below = subtreeOf(behavior, node.id).length - 1;
    const siblings = node.parent
      ? present(behavior.byId.get(node.parent), 'behavior.byId.get(node.parent)').children
      : behavior.roots.map(root => root.id);
    const place = siblings.indexOf(node.id);
    const takes = takesAnotherChild(node);
    return [
      {
        label: 'Rename',
        shortcut: KEYS.rename,
        disabled: no,
        action: () => {
          rename(element);
        },
      },
      {
        label: 'Edit Notes',
        icon: 'note',
        disabled: no,
        action: () => {
          editNotes(node);
        },
      },
      /* linked with an item of another document (ide-links), by the id on the line of links, or by its place */
      host.links.entry(item, behavior.links.get(node.id) ?? `@${node.id}`, no),
      '-',
      {
        label: 'Add Child',
        icon: 'plus',
        disabled:
          no ??
          (takes
            ? null
            : familyOf(node.kind) === 'leaf'
              ? `"${keywordOfNode(node)}" holds no children.`
              : `"${keywordOfNode(node)}" holds exactly one child, and already has it.`),
        submenu: kindsMenu(one => now => addNode(now, node.id, undefined, one), KEYS.addChild),
      },
      {
        label: 'Kind',
        disabled: no,
        submenu: KINDS.map(one => ({
          label: one.menu,
          icon: one.icon,
          checked: node.kind === one.id,
          disabled: kindsFor(node).includes(one.id)
            ? null
            : `It cannot hold the ${counted(node.children.length, 'child', 'children')} it has.`,
          action: () => {
            run(now => setKind(now, node.id, one.id));
          },
        })),
      },
      '-',
      {
        label: 'Move Earlier',
        shortcut: KEYS.moveLeft,
        disabled: no ?? (place === 0 ? 'It is already the first of its siblings.' : null),
        action: () => {
          run(now => moveAmong(now, node.id, -1));
        },
      },
      {
        label: 'Move Later',
        shortcut: KEYS.moveRight,
        disabled: no ?? (place === siblings.length - 1 ? 'It is already the last of its siblings.' : null),
        action: () => {
          run(now => moveAmong(now, node.id, 1));
        },
      },
      {
        label: 'Move Under',
        disabled: no,
        submenu: [
          {
            label: 'Nothing: Make It a Root',
            icon: 'up',
            disabled: node.parent ? null : 'It is a root.',
            action: () => {
              run(now => moveNode(now, node.id, undefined));
            },
          },
          '-',
          ...behavior.nodes
            .filter(other => familyOf(other.kind) !== 'leaf')
            .map(other => ({
              label: `${keywordOfNode(other)}: ${other.label}`,
              depth: other.id.split('.').length - 1,
              checked: other.id === node.parent,
              disabled: other.id === node.parent ? 'It is under it.' : whyNotUnder(behavior, node, other),
              action: () => {
                run(now => moveNode(now, node.id, other.id));
              },
            })),
        ],
      },
      '-',
      arranging(),
      '-',
      {
        label: 'Delete',
        sub: below ? `With the ${counted(below, 'node', 'nodes')} beneath it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => void change(draft => void (draft.text = removedAll(draft.text, [element])), ''),
      },
      ...offered(),
    ];
  };
  /* the label typed in place */
  const typedIn = (element: string, label: string): void => {
    renamingNow.current = null;
    rename(null);
    const id = nodeIdOf(element);
    const node = id ? behavior.byId.get(id) : undefined;
    if (locked || !node || label.trim() === node.label) {
      return;
    }
    run(now => setLabel(now, node.id, label));
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const id = nodeIdOf(selecting.ids[0] ?? '');
      if (id && behavior.byId.has(id)) {
        const next = walked(behavior, id, event.key);
        if (next) {
          pick(elementOf(next));
        }
        return true;
      }
      const first = behavior.roots[0];
      if (!first) {
        return false;
      }
      pick(elementOf(first.id));
      return true;
    },
  });
  const laid = useMemo(
    () =>
      dragging
        ? laidOut(behavior, stored, dragging.offsets)
        : landing
          ? laidLanding(behavior, text, landing)
          : laidOut(behavior, stored),
    [behavior, stored, dragging, landing],
  );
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
        const target = thingAt(surface, now.clientX, now.clientY, 'data-node');
        if (target === null || target === id) {
          return;
        }
        const parent = present(behavior.byId.get(id), 'behavior.byId.get(id)');
        const child = behavior.byId.get(target);
        const why = child
          ? child.parent === id
            ? 'That node is already there.'
            : whyNotUnder(behavior, child, parent)
          : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        run(text => moveNode(text, target, id));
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
  return {
    behavior,
    laid,
    shared,
    others: shared?.others ?? [],
    renaming,
    rename,
    typedIn,
    stopTyping,
    renamingNow,
    plane,
    band,
    dragging,
    refused,
    clearRefused: () => refused && refuse(null),
    relating,
    held,
    selecting,
    findingOf,
    drawnAs: (id: string): string => drawnAs.get(id) ?? id,
    keys,
    menu,
    everything,
    pressNode,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    follow: (id: string | null) => together?.follow(id),
  };
}

/* the words of a node for assistive technology: its keyword and its label */
export const spokenOf = (node: AbmNode): string => `${keywordOfNode(node)}: ${node.label}`;

/* nothing to show but a text */
export type Children = ComponentChildren;
