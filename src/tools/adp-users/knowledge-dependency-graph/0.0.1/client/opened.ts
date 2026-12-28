import {
  type Choice,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Point,
  type Presence,
  type Sheets,
  type Shown,
  type Tool,
  choice,
  relationWays,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { DependencyDocument, DependencyState } from '../document';
import {
  BOX,
  STATES,
  addDependency,
  addNode,
  addNodeAt,
  attached,
  current,
  elementsOf,
  nodeOf,
  placeForNew,
  removeElements,
  turn,
  upgrade,
  whyNotDependency,
} from './operations';
import { followElements } from './follow';
import type { VNode } from 'preact';
import { laidOut } from './layout';
import { nth } from '../../../../../core/platform/present';

/* how the document is changed */
type Change = Sheets<DependencyDocument>['change'];

/* a change of a graph that is one from before is a change of the one of now it is */
const upgrading =
  (change: Change): Change =>
  (by, pick, name) =>
    change(
      (doc, named) => {
        upgrade(doc);
        by(doc, named);
      },
      pick,
      name,
    );

/* the document as it shows: the one of now */
const shownOf = (doc: DeepReadonly<DependencyDocument>): DeepReadonly<DependencyDocument> => current(doc);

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
      follow: followElements,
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
        const marked = picked.startsWith('n.') ? Number(picked.slice(2)) : undefined;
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
                            nth(doc.relations, at).label = label.trim();
                          } else {
                            delete nth(doc.relations, at).label;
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
          subtitle: STATES[stateOf(node.state)].label,
          groups: [
            [
              'Node',
              [
                [
                  'Label',
                  typed(
                    node.label,
                    label => void change(doc => void (nth(doc.elements, at).label = label.trim() || 'New node')),
                    locked,
                  ),
                ],
                [
                  'State',
                  choice(
                    node.state ?? 'todo',
                    Object.entries(STATES).map(([state, said]): Choice => [state, said.label]),
                    state => void change(doc => void (nth(doc.elements, at).state = state as DependencyState)),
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
                          nth(doc.elements, at).owner = owner.trim();
                        } else {
                          delete nth(doc.elements, at).owner;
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
                        void change(doc => void (nth(doc.elements, at).x = x));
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
                        void change(doc => void (nth(doc.elements, at).row = row));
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
            host.properties.leads(node.link, sheets, (doc, link) => void (nth(doc.elements, at).link = link)),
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
