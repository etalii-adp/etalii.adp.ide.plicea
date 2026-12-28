/* What the organization structure's tool is made of beside what it draws (opened.tsx): the Toolbox, which offers each
   type of unit by its sort, the ways to work (Select, and Relation to draw a line between two units), what is added
   where, and the Properties of a unit and of a line. */
import {
  type Choice,
  type DeepReadonly,
  type Doing,
  type MenuEntry,
  type Point,
  type Presence,
  type PropRow,
  type Shown,
  type Tool,
  type ToolboxGroup,
  choice,
  relationWays,
  removes,
  toolBy,
  typed,
} from '../../../../../core/client/common/tool/kit';
import type { LineKind, OrgDocument, UnitKind } from '../document';
import { followElements } from './follow';
import type { VNode } from 'preact';
import { addLine, elementsOf, turnLine, whyNotLine } from './folds-lines-and-findings';
import {
  LINE_TYPES,
  LINE_TYPE_NAMES,
  SORTS,
  TYPES,
  UNIT_TYPES,
  addBelow,
  addUnit,
  childrenOf,
  leadWord,
  moveUnder,
  parentOf,
  placesFor,
  removeElements,
  typeOf,
  under,
  unitOf,
  whyNotUnder,
} from './operations';
import { nth, perhaps } from '../../../../../core/platform/present';
import { drop } from '../../../../../core/platform/drop';
import { BOX, laidOut } from './layout';
import { namesIn } from '../../../../../core/platform/fields';

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = ({
  OrgChart,
}: {
  OrgChart: (props: Shown<OrgDocument> & { together?: Together }) => VNode;
}): Tool =>
  toolBy(host =>
    host.shell.editor<OrgDocument>({
      View: given =>
        OrgChart({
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
      empty: () => ({ units: [], lines: [] }),
      follow: followElements,
      offers: OFFERS,
      ways: WAYS,
      /* several can be selected: everything by Select All, and Delete takes what is selected away */
      selection: {
        all: doc => elementsOf(doc),
        remove: (doc, elements) => void removeElements(doc, elements),
      },
      /* What is dropped on a unit goes under it; what is dropped beside every unit goes to the top. Otherwise it goes
         under the unit that is marked, and to the top where none is. */
      add: (doc, { entry, at, picked }) => {
        const type = typeOf(entry);
        if (at) {
          const on = unitAt(doc, at);
          return addUnit(doc, type, on >= 0 ? nth(doc.units, on).id : undefined);
        }
        const marked = picked.split(' ').find(one => one.startsWith('u.'));
        const place = marked ? Number(marked.slice(2)) : -1;
        return doc.units[place] ? addBelow(doc, place, type) : addUnit(doc, type);
      },
      sheet: (doc, element, sheets) => {
        const { change, locked } = sheets;
        const [what, place] = element.split('.');
        const at = Number(place);
        const named = (id: string): string => doc.units[unitOf(doc, id)]?.name ?? `${id} (no such unit)`;
        if (what === 'l') {
          const line = doc.lines[at];
          if (!line) {
            return null;
          }
          return {
            icon: 'relation',
            title: `${named(line.from)} → ${named(line.to)}`,
            subtitle: perhaps(LINE_TYPES[line.type])?.label ?? 'Line',
            groups: [
              [
                'Line',
                [
                  [
                    'Type',
                    choice(
                      line.type,
                      LINE_TYPE_NAMES.map((type): Choice => [type, LINE_TYPES[type].label]),
                      type => void change(doc => void (nth(doc.lines, at).type = type as LineKind)),
                      locked,
                    ),
                  ],
                  [
                    'Label',
                    typed(
                      line.label ?? '',
                      label =>
                        void change(doc => {
                          if (label.trim()) {
                            nth(doc.lines, at).label = label.trim();
                          } else {
                            delete nth(doc.lines, at).label;
                          }
                        }),
                      locked,
                    ),
                  ],
                  ['From', named(line.from)],
                  ['To', named(line.to)],
                  ['In', sheets.item.name],
                ],
              ],
              !locked && [
                'Change',
                [
                  [
                    '',
                    { action: 'Turn round', icon: 'relation', run: () => void change(doc => void turnLine(doc, at)) },
                  ],
                  [
                    '',
                    {
                      action: 'Remove line',
                      icon: 'x',
                      run: () => void change(doc => void removeElements(doc, [element]), ''),
                    },
                  ],
                ],
              ],
            ],
          };
        }
        const unit = doc.units[at];
        if (what !== 'u' || !unit) {
          return null;
        }
        const type = typeOf(unit.type);
        const person = type === 'person';
        const others = doc.units.flatMap((other, place) =>
          place !== at && unitOf(doc, other.id) === place ? [[other.id, other.name] as Choice] : [],
        );
        const parent = parentOf(doc, at);
        const below = under(doc, at).length;
        const going = below + 1;
        /* the units it can belong to, each as deep as it is drawn; and the top */
        const belongs: Choice[] = [
          ['', 'Nothing: it is at the top'],
          ...placesFor(doc, at)
            .filter(one => !whyNotUnder(doc, at, one.at))
            .map((one): Choice => [
              nth(doc.units, one.at).id,
              `${'  '.repeat(one.depth)}${nth(doc.units, one.at).name}`,
            ]),
        ];
        /* the lines of a type from this unit, or to it, as a list of the units on their other ends */
        const lineRow = (label: string, type: LineKind, outward: boolean): PropRow => {
          const ends = doc.lines
            .filter(line => line.type === type && (outward ? line.from === unit.id : line.to === unit.id))
            .map(line => (outward ? line.to : line.from));
          return [
            label,
            {
              many: others.filter(([id]) => ends.includes(id)),
              options: others.filter(
                ([id]) => !ends.includes(id) && !whyNotLine(doc, outward ? unit.id : id, outward ? id : unit.id, type),
              ),
              add: id =>
                void change(doc => {
                  const other = unitOf(doc, id);
                  addLine(doc, outward ? at : other, outward ? other : at, type);
                }),
              remove: id =>
                void change(doc => {
                  doc.lines = doc.lines.filter(
                    line =>
                      !(
                        line.type === type &&
                        line.from === (outward ? unit.id : id) &&
                        line.to === (outward ? id : unit.id)
                      ),
                  );
                }),
              lock: locked,
            },
          ];
        };
        const text = (key: 'lead' | 'role' | 'about', value: string): void =>
          void change(doc => {
            if (value.trim()) {
              nth(doc.units, at)[key] = value.trim();
            } else {
              drop(nth(doc.units, at), key);
            }
          });
        return {
          icon: TYPES[type].icon,
          colour: SORTS[TYPES[type].sort].colour,
          title: unit.name,
          subtitle: `${TYPES[type].label} · ${SORTS[TYPES[type].sort].label}`,
          groups: [
            [
              TYPES[type].label,
              [
                [
                  'Name',
                  typed(
                    unit.name,
                    name => void change(doc => void (nth(doc.units, at).name = name.trim() || nth(doc.units, at).name)),
                    locked,
                  ),
                ],
                [
                  'Type',
                  choice(
                    type,
                    UNIT_TYPES.map((one): Choice => [one, `${TYPES[one].label} (${SORTS[TYPES[one].sort].label})`]),
                    to => void change(doc => void (nth(doc.units, at).type = to as UnitKind)),
                    locked,
                  ),
                ],
                person
                  ? [
                      'Role',
                      typed(
                        unit.role ?? '',
                        role => {
                          text('role', role);
                        },
                        locked,
                      ),
                    ]
                  : [
                      leadWord(type),
                      typed(
                        unit.lead ?? '',
                        lead => {
                          text('lead', lead);
                        },
                        locked,
                      ),
                    ],
                [
                  'About',
                  typed(
                    unit.about ?? '',
                    about => {
                      text('about', about);
                    },
                    locked,
                    true,
                  ),
                ],
                ['In', sheets.item.name],
              ],
            ],
            [
              'Hierarchy',
              [
                [
                  'Belongs to',
                  choice(
                    parent >= 0 ? nth(doc.units, parent).id : '',
                    belongs,
                    id =>
                      void change(
                        doc => void moveUnder(doc, at, id ? unitOf(doc, id) : undefined),
                        () => element,
                      ),
                    locked,
                  ),
                ],
                ['Directly under it', String(childrenOf(doc, at).length)],
                ['Under it in all', String(below)],
              ],
            ],
            [
              'Lines',
              [
                lineRow('Dotted line to', 'dotted', true),
                lineRow('Dotted lines from', 'dotted', false),
                lineRow('Member of', 'member', true),
                lineRow('Members', 'member', false),
                lineRow('Works with', 'works-with', true),
              ],
            ],
            host.properties.leads(unit.link, sheets, (doc, link) => void (nth(doc.units, at).link = link)),
            removes(
              going > 1 ? `unit and the ${below === 1 ? 'unit' : `${below} units`} under it` : 'unit',
              () => void change(doc => void removeElements(doc, [element]), ''),
              locked,
            ),
          ],
        };
      },
    }),
  );

/* the unit at a point of the plane, by its place; -1 where none is */
export function unitAt(doc: DeepReadonly<OrgDocument>, point: Point): number {
  const found = laidOut(doc).boxes.find(
    box => point.x >= box.x && point.x <= box.x + BOX.width && point.y >= box.y && point.y <= box.y + BOX.height,
  );
  return found ? found.at : -1;
}

/* what a chart asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  /* the entry "Collaborate" of its context menus, where the page offers one */
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}

/* the Toolbox: each type of unit, by its sort */
export const OFFERS: readonly ToolboxGroup[] = namesIn(SORTS).map(sort => ({
  title: SORTS[sort].label,
  entries: UNIT_TYPES.filter(type => TYPES[type].sort === sort).map(type => ({
    id: type,
    label: TYPES[type].label,
    icon: TYPES[type].icon,
    colour: SORTS[sort].colour,
  })),
}));

/* the ways to work on a chart: select, and drag a unit onto another; or draw a line between two units */
export const WAYS = relationWays(
  'Click a unit or a line to select it, Shift-click to add to the selection, drag over the empty chart to select with a frame, and drag a unit onto another to make it belong to that one',
  'Drag from one unit to another to draw a dotted line from the first to the second; its type is changed in the Properties',
);
