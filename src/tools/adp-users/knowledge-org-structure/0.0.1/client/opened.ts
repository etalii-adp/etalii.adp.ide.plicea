/* What the organization structure's tool is made of beside what it draws (opened.tsx): the Toolbox, which offers each
   type of unit by its sort, the ways to work (Select, and Relation to draw a line between two units), what is added
   where, and the Properties of a unit and of a line. */
import { perhaps } from '../../../../../core/platform/present';
import type { Laid } from './layout';
import type { Collaborator, HeldSelect, KeyScope } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { UnitSort } from '../document';
import type { Shown } from '../../../../../core/client/common/tool/kit';
import type { VNode } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LineKind, OrgDocument, UnitKind } from '../document';
import {
  addBelow,
  addBeside,
  addUnit,
  childrenOf,
  colourOf,
  moveAmong,
  removeUnit,
  subtitleOf,
  topsOf,
  whyNotAmong,
  LINE_TYPE_NAMES,
  LINE_TYPES,
  leadWord,
  linesOf,
  moveUnder,
  parentOf,
  placesFor,
  removeElements,
  SORTS,
  TYPES,
  typeOf,
  under,
  unitOf,
  UNIT_TYPES,
  whyNotUnder,
} from './operations';
import {
  addLine,
  elementOfId,
  elementsOf,
  findingsOf,
  foldAll,
  idOfElement,
  relabel,
  toggleFold,
  type Finding,
  turnLine,
  whyNotLine,
} from './folds-lines-and-findings';
import {
  choice,
  removes,
  typed,
  type Choice,
  type DeepReadonly,
  toolBy,
  type Tool,
  type Point,
  type MenuEntry,
  type Presence,
  type Doing,
  type ToolboxGroup,
  type PropRow,
  relationWays,
  RELATION,
  addsToSelection,
  follow,
  middleOf,
  onPlane,
  selectingOf,
  showMiddle,
  still,
  take,
  thingAt,
  useHeldSelect,
  KEYS,
  canvasKeys,
  markKept,
  type Marked,
  idsOf,
} from '../../../../../core/client/common/tool/kit';
import { BOX, laidOut, toPoint } from './layout';
import { drop } from '../../../../../core/platform/drop';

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
          return addUnit(doc, type, on >= 0 ? doc.units[on].id : undefined);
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
                      type => void change(doc => void (doc.lines[at].type = type as LineKind)),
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
                            doc.lines[at].label = label.trim();
                          } else {
                            delete doc.lines[at].label;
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
            .map((one): Choice => [doc.units[one.at].id, `${'  '.repeat(one.depth)}${doc.units[one.at].name}`]),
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
              doc.units[at][key] = value.trim();
            } else {
              drop(doc.units[at], key);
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
                    name => void change(doc => void (doc.units[at].name = name.trim() || doc.units[at].name)),
                    locked,
                  ),
                ],
                [
                  'Type',
                  choice(
                    type,
                    UNIT_TYPES.map((one): Choice => [one, `${TYPES[one].label} (${SORTS[TYPES[one].sort].label})`]),
                    to => void change(doc => void (doc.units[at].type = to as UnitKind)),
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
                    parent >= 0 ? doc.units[parent].id : '',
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
            host.properties.leads(unit.link, sheets, (doc, link) => void (doc.units[at].link = link)),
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
export const OFFERS: readonly ToolboxGroup[] = (Object.keys(SORTS) as Array<keyof typeof SORTS>).map(sort => ({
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

/* what can be done with a unit's lines, for its context menu: a line of each type to each other unit */
export function lineEntries(
  doc: DeepReadonly<OrgDocument>,
  at: number,
  no: string | null,
  run: (operation: (doc: OrgDocument) => string) => void,
): MenuEntry[] {
  const unit = doc.units[at];
  if (!unit) {
    return [];
  }
  return LINE_TYPE_NAMES.map(type => ({
    label: `Add ${LINE_TYPES[type].label} To`,
    disabled: no,
    submenu: doc.units.flatMap((other, place) =>
      place === at
        ? []
        : [
            {
              label: other.name,
              disabled: whyNotLine(doc, unit.id, other.id, type),
              action: () => {
                run(d => addLine(d, at, place, type));
              },
            },
          ],
    ),
  }));
}
/* how many lines a unit has, as its menu says what Delete takes with it */
export const linesSaid = (doc: DeepReadonly<OrgDocument>, at: number): number => linesOf(doc, at).length;

/* ---- what the chart works out and does while it shows: its template (opened.tsx) draws what this answers ---------- */

/* how far the pointer moves before a press on a unit is a drag */
const STILL = 4;

/* the props the template is drawn with */
export type OrgShown = Shown<OrgDocument> & { together?: Together };

/* A unit that is dragged onto another: where the pointer is on the plane, and the unit it would go under there. */
export interface Dragging {
  at: number;
  point: Point;
  onto: number;
}

/* what OrgChart is drawn with (useOrgChart) */
export interface DrawnOrgChart {
  laid: Laid | null;
  shared: Presence | null;
  others: readonly Collaborator[];
  renaming: string | null;
  rename: Dispatch<StateUpdater<string | null>>;
  typedIn: (element: string, text: string) => void;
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
  keys: KeyScope;
  menu: (event: MouseEvent) => void;
  everything: () => MenuEntry[];
  pressUnit: (at: number) => (event: PointerEvent) => void;
  boxOf: (id: string) => { x: number; y: number; width: number; height: number } | undefined;
  looked: () => void;
  pointed: (event: PointerEvent) => void;
  away: () => void;
  unfollow: (event: PointerEvent) => void;
  fold: (at: number) => void;
  follow: (id: string | null) => void;
}

/* What the organization chart shows and does: its tree, its layout, and the changes of each gesture. */
export function useOrgChart({
  host,
  item,
  doc,
  picked,
  pick,
  locked,
  change,
  way,
  choose,
  together,
}: OrgShown): DrawnOrgChart {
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
  /* the unit or line whose name is typed in place */
  const [renaming, rename] = useState<string | null>(null);
  /* the same as it is this moment: Enter and Escape end a rename before the page is drawn again, and the blur of the
     field that follows then names nothing, so that a name is not given twice, nor given at all after Escape */
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const plane = useRef<HTMLDivElement>(null);
  /* the element that is marked, by its id, and the document it was marked in */
  const marked = useRef<Marked<NonNullable<typeof doc>>>({});
  /* the line that is being drawn, from a unit to the pointer, as the svg draws it */
  const [band, drawBand] = useState<string | null>(null);
  /* the unit that is dragged onto another */
  const [dragging, drag] = useState<Dragging | null>(null);
  /* what a drag that was let go was refused for, said on the canvas until the next one */
  const [refused, refuse] = useState<string | null>(null);
  const relating = way === RELATION && !locked;
  /* Shift held chooses Select for as long as it is, where Relation is chosen */
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null || dragging !== null,
    choose: to => choose?.(to),
  }));
  /* what is selected: a unit is not moved freely, as the chart lays itself out, and goes under another by a drag */
  const selecting = selectingOf({ picked, pick, change, locked }, () => undefined, { held });
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.org-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  /* what this page marked, told to the others while the chart is shared */
  const markedAll = doc ? selecting.ids.flatMap(element => idOfElement(doc, element) ?? []) : [];
  useEffect(() => {
    if (shared) {
      together?.report({ selection: markedAll });
    }
  }, [!!shared, markedAll.join(' ')]);
  /* what is marked stays marked where another's change gave it another place, as a unit taken away before it */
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
  /* what is wrong with the chart is listed in the Problems window while it shows, and picking one there selects what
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
  const findingOf = new Map<string, Finding>();
  for (const finding of findings) {
    if (!findingOf.has(finding.element)) {
      findingOf.set(finding.element, finding);
    }
  }

  const no = locked ? 'The organization structure cannot be changed.' : null;
  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (doc: OrgDocument) => string, typing = false): void => {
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
  /* a submenu of every type of unit, each adding one as made says */
  const typesMenu = (made: (type: UnitKind) => (doc: OrgDocument) => string): MenuEntry[] =>
    (Object.keys(SORTS) as Array<keyof typeof SORTS>).flatMap((sort, i) => [
      ...(i ? ['-' as const] : []),
      ...UNIT_TYPES.filter(type => TYPES[type].sort === sort).map(type => ({
        label: TYPES[type].label,
        icon: TYPES[type].icon,
        action: () => {
          run(made(type), true);
        },
      })),
    ]);
  /* what can be done on the chart beside its units */
  const everything = (): MenuEntry[] => [
    { label: 'Add at the Top', icon: 'plus', disabled: no, submenu: typesMenu(type => d => addUnit(d, type)) },
    '-',
    {
      label: 'Expand All',
      disabled: no,
      action: () => {
        run(d => {
          foldAll(d, false);
          return picked;
        });
      },
    },
    {
      label: 'Collapse All',
      disabled: no,
      action: () => {
        run(d => {
          foldAll(d, true);
          return '';
        });
      },
    },
    ...offered(),
  ];
  /* what can be done to a unit or a line, for its context menu; to several that are selected, Delete */
  const actions = (element: string): MenuEntry[] => {
    if (!doc) {
      return [];
    }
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
    if (what === 'l') {
      const line = doc.lines[at];
      if (!line) {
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
          label: 'Type',
          disabled: no,
          submenu: LINE_TYPE_NAMES.map(type => ({
            label: LINE_TYPES[type].label,
            checked: line.type === type,
            action: () => {
              run(d => {
                d.lines[at].type = type;
                return element;
              });
            },
          })),
        },
        {
          label: 'Turn Round',
          icon: 'relation',
          disabled: no,
          action: () => {
            run(d => turnLine(d, at));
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
    const unit = doc.units[at];
    if (!unit) {
      return [];
    }
    const type = typeOf(unit.type);
    const below = under(doc, at).length;
    const kids = childrenOf(doc, at).length;
    const parent = parentOf(doc, at);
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
      host.links.entry(item, unit.id, no),
      '-',
      {
        label: `Add ${TYPES[TYPES[type].below].label} Under It`,
        shortcut: KEYS.addChild,
        icon: 'plus',
        disabled: no,
        action: () => {
          run(d => addBelow(d, at), true);
        },
      },
      { label: 'Add Under It', disabled: no, submenu: typesMenu(to => d => addBelow(d, at, to)) },
      {
        label: `Add ${TYPES[type].label} Beside It`,
        shortcut: KEYS.addSibling,
        disabled: no,
        action: () => {
          run(d => addBeside(d, at), true);
        },
      },
      {
        label: 'Type',
        disabled: no,
        submenu: UNIT_TYPES.map(one => ({
          label: TYPES[one].label,
          icon: TYPES[one].icon,
          checked: type === one,
          action: () => {
            run(d => {
              d.units[at].type = one;
              return element;
            });
          },
        })),
      },
      !!kids && {
        label: unit.folded ? 'Expand' : 'Collapse',
        shortcut: KEYS.fold,
        disabled: no,
        action: () => {
          run(d => toggleFold(d, at));
        },
      },
      '-',
      {
        label: 'Move Left',
        shortcut: KEYS.moveLeft,
        disabled: no || whyNotAmong(doc, at, -1),
        action: () => {
          run(d => moveAmong(d, at, -1));
        },
      },
      {
        label: 'Move Right',
        shortcut: KEYS.moveRight,
        disabled: no || whyNotAmong(doc, at, 1),
        action: () => {
          run(d => moveAmong(d, at, 1));
        },
      },
      {
        label: 'Move Under',
        disabled: no,
        submenu: [
          {
            label: 'Nothing: to the Top',
            icon: 'up',
            disabled: parent < 0 ? 'It is at the top.' : null,
            action: () => {
              run(d => moveUnder(d, at, undefined));
            },
          },
          '-',
          ...placesFor(doc, at).map(one => ({
            label: doc.units[one.at].name || '(no name)',
            depth: one.depth,
            checked: one.at === parent,
            disabled: whyNotUnder(doc, at, one.at),
            action: () => {
              run(d => moveUnder(d, at, one.at));
            },
          })),
        ],
      },
      ...lineEntries(doc, at, no, run),
      '-',
      {
        label: 'Delete',
        sub: below ? `With the ${below === 1 ? 'unit' : `${below} units`} under it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => removeElements(d, [element]));
        },
      },
      !!kids && {
        label: 'Delete Only This Unit',
        sub: 'What is under it goes to the unit above it',
        disabled: no,
        action: () => {
          run(d => {
            removeUnit(d, at, true);
            return '';
          });
        },
      },
      ...offered(),
    ];
  };
  /* the name typed in place is the element's name or label */
  const typedIn = (element: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    if (!doc) {
      return;
    }
    const [what, place] = element.split('.');
    const was = what === 'u' ? doc.units[Number(place)]?.name : doc.lines[Number(place)]?.label;
    if (locked || (what === 'u' && was === undefined) || text.trim() === (was ?? '')) {
      return;
    }
    void change(d => {
      relabel(d, element, text);
    });
  };
  const stopTyping = (): void => {
    renamingNow.current = null;
    rename(null);
  };
  /* the keys of the chart, as every canvas has them (keys.ts), and the arrows, which walk the chart */
  const keys = canvasKeys({
    selecting,
    actions,
    renaming,
    ways: WAYS,
    locked,
    choose,
    more: event => {
      if (!doc || !event.key.startsWith('Arrow') || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
        return false;
      }
      if (selecting.ids.length > 1) {
        return false;
      }
      const [what, place] = (selecting.ids[0] ?? '').split('.');
      const at = Number(place);
      if (what === 'u' && doc.units[at]) {
        const next = walked(doc, at, event.key);
        if (next >= 0) {
          pick(`u.${next}`);
        }
        return true;
      }
      const first = topsOf(doc)[0];
      if (first === undefined || what === 'l') {
        return false;
      }
      pick(`u.${first}`);
      return true;
    },
  });
  const laid = doc ? laidOut(doc) : null;
  /* Draws a line from a unit to the pointer, and once it is let go makes it: on another unit, a dotted line from the
     first to the second; on the unit itself or beside every unit, nothing. */
  const connect = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    const from = laid?.byUnit.get(at);
    if (!surface || !from || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    /* the keys of the chart are heard from here on */
    surface.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    let moved = false;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!moved && still(dx, dy)) {
          return;
        }
        moved = true;
        drawBand(toPoint(from, onPlane(surface, { x: now.clientX, y: now.clientY })));
      },
      up: now => {
        drawBand(null);
        if (!moved) {
          pick(`u.${at}`);
          return;
        }
        const target = thingAt(surface, now.clientX, now.clientY, 'data-unit');
        if (target === null) {
          return;
        }
        const other = Number(target);
        const why = doc && doc.units[other] ? whyNotLine(doc, doc.units[at].id, doc.units[other].id, 'dotted') : null;
        if (why) {
          refuse(why);
          return;
        }
        refuse(null);
        run(d => addLine(d, at, other, 'dotted') || picked);
      },
      cancel: () => {
        drawBand(null);
      },
    });
  };
  /* A unit pressed and dragged onto another goes under it, with everything under it, once it is let go there. */
  const carry = (event: PointerEvent, at: number): void => {
    const surface = plane.current;
    if (!surface || locked || event.button || !doc) {
      return;
    }
    const [x, y] = [event.clientX, event.clientY];
    let going: Dragging | null = null;
    const move = (now: PointerEvent): void => {
      if (!going && Math.hypot(now.clientX - x, now.clientY - y) < STILL) {
        return;
      }
      const target = thingAt(surface, now.clientX, now.clientY, 'data-unit');
      const over = target === null ? -1 : Number(target);
      const onto = over >= 0 && over !== parentOf(doc, at) && !whyNotUnder(doc, at, over) ? over : -1;
      going = { at, point: onPlane(surface, { x: now.clientX, y: now.clientY }), onto };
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
      /* the click that letting go gives is not one on the unit */
      const swallow = (click: Event): void => {
        click.stopPropagation();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => {
        removeEventListener('click', swallow, true);
      }, 0);
      if (was.onto >= 0) {
        run(d => moveUnder(d, at, was.onto));
      }
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', end, true);
  };
  /* a press on a unit: with Relation it starts a line, and otherwise selects it and carries it onto another */
  const pressUnit = (at: number) => {
    const press = selecting.press(`u.${at}`);
    return (event: PointerEvent): void => {
      if (renaming === `u.${at}`) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, at);
      } else {
        press(event);
        if (!addsToSelection(event)) {
          carry(event, at);
        }
      }
    };
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): { x: number; y: number; width: number; height: number } | undefined => {
    if (!doc || !laid) {
      return undefined;
    }
    const element = elementOfId(doc, id);
    if (element?.startsWith('u.')) {
      const box = laid.byUnit.get(Number(element.slice(2)));
      return box && { x: box.x, y: box.y, width: BOX.width, height: BOX.height };
    }
    const curve = element ? laid.curves[Number(element.slice(2))] : null;
    return curve
      ? {
          x: Math.min(curve.start.x, curve.end.x),
          y: Math.min(curve.start.y, curve.end.y) - 6,
          width: Math.abs(curve.end.x - curve.start.x),
          height: Math.abs(curve.end.y - curve.start.y) + 12,
        }
      : undefined;
  };
  /* the context menu of the surface: of what was right-clicked, and otherwise of the chart */
  const menu = (event: MouseEvent): void => {
    const on = (event.target as Element).closest('[data-el],[data-link]');
    const element = on?.getAttribute('data-el') ?? on?.getAttribute('data-link') ?? undefined;
    if (element && !selecting.on(element)) {
      pick(element);
    }
    host.shell.menu(element ? actions(element) : everything(), event.clientX, event.clientY);
  };
  /* the pointer of this page, told to the others while the chart is shared */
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
  /* a page that moves its surface itself follows no one */
  const unfollow = (event: PointerEvent): void => {
    if (shared?.following && !(event.target as Element).closest('.kx,.co-row')) {
      together?.follow(null);
    }
  };
  return {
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
    keys,
    menu,
    everything,
    pressUnit,
    boxOf,
    looked,
    pointed,
    away,
    unfollow,
    fold: (at: number) => {
      run(d => toggleFold(d, at));
    },
    follow: (id: string | null) => together?.follow(id),
  };
}

/* the unit an arrow key walks to from a unit: up to the unit it belongs to, down to the first under it that shows, and
   left or right to the one beside it; -1 where there is none */
export function walked(doc: DeepReadonly<OrgDocument>, at: number, key: string): number {
  const parent = parentOf(doc, at);
  if (key === 'ArrowUp') {
    return parent;
  }
  if (key === 'ArrowDown') {
    return doc.units[at]?.folded ? -1 : (childrenOf(doc, at)[0] ?? -1);
  }
  const siblings = parent < 0 ? topsOf(doc) : childrenOf(doc, parent);
  const place = siblings.indexOf(at);
  return siblings[place + (key === 'ArrowLeft' ? -1 : 1)] ?? -1;
}

/* the colour, icon and words of a unit as it is drawn */
export const lookOf = (
  unit: DeepReadonly<OrgDocument>['units'][number],
): {
  type: UnitKind;
  sort: UnitSort;
  icon: string;
  colour: string;
  symbol: { kind: string; icon: string; colour: string };
  label: string;
  subtitle: string;
} => {
  const type = typeOf(unit.type);
  return {
    type,
    sort: TYPES[type].sort,
    icon: TYPES[type].icon,
    colour: colourOf(type),
    /* the icon as an item's is drawn, in the colour of its sort */
    symbol: { kind: 'orgchart', icon: TYPES[type].icon, colour: SORTS[TYPES[type].sort].colour },
    label: TYPES[type].label,
    subtitle: subtitleOf(unit),
  };
};
/* the colour of a line, by its type */
export const lineColour = (type: string): string =>
  type === 'member' ? 'var(--purple)' : type === 'works-with' ? 'var(--teal)' : 'var(--muted)';
