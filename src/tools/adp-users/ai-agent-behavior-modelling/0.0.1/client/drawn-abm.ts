/* The agent behavior model as the page opens it, its properties, and where a dragged node lands. */
import { followElements } from './follow';
import type { RefObject, VNode } from 'preact';
import {
  type Choice,
  type Collaborator,
  type DeepReadonly,
  type Doing,
  type HeldSelect,
  type KeyScope,
  type MenuEntry,
  type Presence,
  type PropRow,
  type PropSheet,
  type Sheets,
  type Shown,
  type Tool,
  choice,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { AbmBox } from '../document';
import { newEmptyFile } from '../disk/starter';
import {
  FAMILIES,
  type Laid,
  OFFERS,
  WAYS,
  addedFrom,
  colourOf,
  elementOf,
  laidOf,
  laidOut,
  nodeIn,
  removedAll,
} from './opened';
import { keywordOfNode, readBehavior } from '../format/body';
import { type Edited, setAttempts, setKind, setLabel, setNotes } from '../format/edit';
import { type Corner, arranged, subtreeOf } from '../format/layout';
import { counted, kindOf } from '../format/kinds';
import { kindsFor } from '../format/move-node';
import type { Arranged } from '../format/arrange';
import { readRegistration } from '../format/registration';
import type { Behavior, Finding } from '../format/abm-shapes';
import { present } from '../../../../../core/platform/present';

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
      follow: followElements,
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
  places?: ReadonlyMap<string, string> | undefined;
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
  rename: (element: string | null) => void;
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
