/* What the canvas of a project's structure shows and what a person does on it, worked out before it is drawn: opened.tsx
   holds only what is drawn. The Toolbox offers the types found at and below the folder of the canvas, the shapes of
   UML and of flowcharts, the design patterns, and notes; what is dragged or double clicked is put on the canvas. An
   element is selected, moved, framed and removed as on every canvas, its corner resizes it, and an arrow is drawn from
   an anchor of one element to another element, or to an anchor of it; with the way Relation from anywhere on it. The
   Properties change what an element is shown as. */
import type { FoundTypes } from './types';
import type { RefObject } from 'preact';
import type { HeldSelect, KeyScope } from '../../../../../core/client/common/tool/kit';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { Curve } from './layout';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { h, type VNode } from 'preact';
import {
  canvasKeys,
  choice,
  draw,
  idsOf,
  KEYS,
  middleOf,
  onPlane,
  relate,
  RELATION,
  relationWays,
  removes,
  addsToSelection,
  selectingOf,
  showMiddle,
  sought,
  take,
  thingAt,
  toolBy,
  typed,
  useHeldSelect,
  useLive,
  useStickyNotes,
  follow,
  inFull,
  ItemIcon,
  still,
  type Choice,
  type DeepReadonly,
  type Doing,
  type Item,
  type MenuEntry,
  type Point,
  type Presence,
  type PropGroup,
  type PropSheet,
  type Sheets,
  type Shown,
  type StickyView,
  type Tool,
  type ToolboxGroup,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import type { FigureElement, StructureDocument, StructureElement, TypeElement } from '../document';
import type { Figure } from '../definition';
import { figureName, figureOf, figureOfForm, FIGURES } from '../figures';
import { anchorsOf, curveTo, endAt, laidOut, type Attached, type Box } from './layout';
import {
  addFigure,
  addNote,
  addRelation,
  addType,
  allOf,
  attached,
  calledOf,
  changeNote,
  drawnAs,
  elementOf,
  findingsOf,
  missingSaid,
  moveElement,
  NOTE_COLOURS,
  placeForNew,
  reconnect,
  relabel,
  relationOf,
  removeAll,
  resizeElement,
  showAs,
  sized,
  turn,
  type End,
} from '../operations';
import type { StructureLanguage } from '../language';
import { shortName } from '../source';
import { typesOf, watchTypes, type FoundDeclaration } from './types';

type Doc = StructureDocument;

/* what an entry of the Toolbox adds: its sort, and which one */
const TYPE = 'type:';
const FIGURE = 'figure:';
const NOTE = 'note';
const DOCUMENT = 'document:';
/* the kind of a Markdown document of the project, whose text a note can show */
const MARKDOWN = 'doc';

/* the ways to work on the canvas */
export const WAYS = relationWays(
  'Click an element or an arrow to select it, Shift-click to add to the selection, drag over the empty canvas to select with a frame, and drag what is selected to move it',
  'Drag from one element to another to link them with an arrow; let go on an anchor to attach it there',
);

/* what the tool asks of a collaboration, for the document it shows (spec 102, contracts/tool-contract.md) */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
/* what the template hands in, so that this module takes nothing of it */
export interface Drawn {
  Structure: (props: Shown<Doc> & { together: Together; language: StructureLanguage }) => VNode;
  /* the small drawings of the Toolbox: a figure, and the letter of a sort of type */
  Sketch: (props: { figure: Figure }) => VNode;
  Badge: (props: { form: string }) => VNode;
  /* what the project shows that holds no canvas yet */
  Start: (props: { create: (() => void) | null; higher: (() => void) | undefined }) => VNode;
}

/* the Markdown documents at and below the folder of a canvas */
const documentsOf = (host: ToolHost, canvas: Item): Item[] =>
  host.hierarchy.ofKind(MARKDOWN).filter(one => {
    for (let at = one.parent; at; at = at.parent) {
      if (at.id === canvas.parent?.id) {
        return true;
      }
    }
    return false;
  });
/* the entry of a type: its name and its file, as two files may each declare one of a name */
const entryOf = (type: FoundDeclaration): string => `${TYPE}${type.fullName}|${type.file}`;

/* The Toolbox of a canvas: the types of its source as they are known now, and the figures */
const offersOf =
  (language: StructureLanguage, host: ToolHost, { Sketch, Badge }: Drawn) =>
  (canvas: Item): readonly ToolboxGroup[] => {
    const { types } = typesOf(host, canvas);
    const figures = (group: Array<Figure['group']>) =>
      FIGURES.filter(figure => group.includes(figure.group)).map(figure => ({
        id: FIGURE + figureName(figure),
        label: figure.name,
        drawing: Sketch({ figure }),
        hint: figure.about ? `${figure.family}: ${figure.about}` : figure.family,
      }));
    return [
      ...language.sections.map(({ title, forms }) => ({
        title,
        entries: types
          .filter(type => (forms as readonly string[]).includes(type.form))
          .map(type => ({
            id: entryOf(type),
            label: type.name,
            drawing: Badge({ form: type.form }),
            hint: `${type.form}${type.namespace ? ` of ${type.namespace}` : ''} in ${type.file}`,
          })),
      })),
      { title: 'UML and flowchart', two: true, entries: figures(['uml', 'flowchart']) },
      { title: 'Design patterns', two: true, entries: figures(['pattern']) },
      {
        title: 'Notes',
        entries: [
          {
            id: NOTE,
            label: 'Note',
            icon: 'note',
            colour: 'yellow',
            hint: 'A note typed in on the canvas, in Markdown',
          },
          ...documentsOf(host, canvas).map(one => ({
            id: DOCUMENT + one.id,
            label: one.name,
            icon: 'doc',
            colour: 'blue',
            hint: 'A Markdown document of the project, shown as a note',
          })),
        ],
      },
    ];
  };

/* Puts what an entry of the Toolbox names on the canvas, its middle where it was dropped, and answers its id. */
function put(host: ToolHost, doc: Doc, canvas: Item, entry: string, at: Point | undefined, picked: string): string {
  const place = at ?? placeForNew(doc, idsOf(picked).at(-1));
  let id = '';
  if (entry.startsWith(TYPE)) {
    const type = typesOf(host, canvas).types.find(one => entryOf(one) === entry);
    id = type ? addType(doc, place, type) : '';
  } else if (entry.startsWith(FIGURE)) {
    id = addFigure(doc, place, entry.slice(FIGURE.length));
  } else {
    const of = entry.startsWith(DOCUMENT) ? entry.slice(DOCUMENT.length) : undefined;
    id = addNote(doc, place, { of, author: host.shell.me() });
  }
  const made = doc.elements.find(one => one.id === id);
  if (made && at) {
    moveElement(doc, id, -made.width / 2, -made.height / 2);
  }
  return id;
}

/* the figures as a choice, by what they are called */
const FIGURE_CHOICES: readonly Choice[] = FIGURES.map((figure): Choice => [
  figureName(figure),
  `${figure.name} (${figure.group === 'pattern' ? `${figure.family.toLowerCase()} pattern` : figure.family})`,
]);
const anchorChoices = (one: DeepReadonly<StructureElement>): Choice[] => [
  ['', 'The nearest side'],
  ...anchorsOf(one).map((anchor): Choice => [
    anchor.id,
    anchor.means ?? anchor.id.charAt(0).toUpperCase() + anchor.id.slice(1),
  ]),
];

/* opens the file of a type, where the project has it as an item */
export const fileOf = (host: ToolHost, canvas: Item, one: DeepReadonly<TypeElement>): Item | undefined =>
  host.hierarchy.byPath(canvas, typesOf(host, canvas).of(one.type, one.file)?.file ?? one.file);
/* the Markdown document a note shows, where the project still has it */
const documentOf = (host: ToolHost, of: string | undefined): Item | undefined =>
  of ? host.hierarchy.byId(of) : undefined;

/* what a type is in: as its source says it, or, where that has it no more, what its name says */
const namespaceOf = (one: DeepReadonly<TypeElement>, type: FoundDeclaration | undefined): string =>
  type?.namespace ?? one.type.replace(/(?:^|\.|::)[^.:/]+$/, '').replace(/^\.$/, '');
/* what the Properties show of a type: what the source says of it, and what it is shown as */
function typeGroups(
  language: StructureLanguage,
  host: ToolHost,
  sheets: Sheets<Doc>,
  one: DeepReadonly<TypeElement>,
  type: FoundDeclaration | undefined,
): PropGroup[] {
  const own = figureOf(figureOfForm(one.form))?.name ?? 'Class';
  const file = fileOf(host, sheets.item, one);
  const moved = type && type.file !== one.file;
  return [
    [
      `${language.name} ${type?.form ?? one.form}`,
      [
        ['Name', type?.name ?? shortName(one.type)],
        [language.around.called, namespaceOf(one, type) || language.around.none],
        ['Sort', [...(type?.modifiers ?? []), type?.form ?? one.form].join(' ')],
        ...(type?.bases.length ? ([[language.basesOf(type.form), type.bases.join(', ')]] as PropGroup[1]) : []),
        ['File', type?.file ?? one.file],
        ...(file
          ? ([
              [
                '',
                {
                  action: `Open ${language.name} file`,
                  icon: 'code',
                  run: () => {
                    host.shell.openDoc(file);
                  },
                },
              ],
            ] as PropGroup[1])
          : []),
        ...((moved || (type && type.form !== one.form)) && !sheets.locked
          ? ([
              [
                '',
                {
                  action: 'Take over from the source',
                  icon: 'refresh',
                  run: () =>
                    void sheets.change(doc => {
                      const now = doc.elements.find(each => each.id === one.id);
                      if (now?.is === 'type') {
                        now.file = type.file;
                        now.form = type.form;
                      }
                    }),
                },
              ],
            ] as PropGroup[1])
          : []),
      ],
    ],
    [
      'Visual',
      [
        [
          'Shown as',
          sought(
            one.figure ?? '',
            [
              ['', `${own} (as its source says)`],
              ...FIGURE_CHOICES.filter(([name]) => name !== figureOfForm(one.form)),
            ],
            name =>
              void sheets.change(doc => {
                showAs(doc, one.id, name || undefined, type?.members.length ?? 0);
              }),
            sheets.locked,
            'Search visuals',
          ),
        ],
      ],
    ],
  ];
}
function figureGroups(sheets: Sheets<Doc>, one: DeepReadonly<FigureElement>): PropGroup[] {
  const figure = drawnAs(one);
  return [
    [
      figure.group === 'pattern' ? 'Design pattern' : 'Shape',
      [
        [
          'Label',
          typed(
            one.label,
            label =>
              void sheets.change(doc => {
                relabel(doc, one.id, label);
              }),
            sheets.locked,
          ),
        ],
        [
          'Shown as',
          sought(
            one.figure,
            FIGURE_CHOICES,
            name =>
              void sheets.change(doc => {
                showAs(doc, one.id, name);
              }),
            sheets.locked,
            'Search visuals',
          ),
        ],
        ...(figure.about ? ([['About', figure.about]] as PropGroup[1]) : []),
      ],
    ],
  ];
}
function noteGroups(host: ToolHost, sheets: Sheets<Doc>, one: DeepReadonly<StructureElement>): PropGroup[] {
  if (one.is !== 'note') {
    return [];
  }
  const shows = documentOf(host, one.of);
  const added = one.addedAt ? new Date(one.addedAt) : undefined;
  return [
    [
      'Note',
      [
        ['Added by', one.author || 'Unknown'],
        ['Added', added && !Number.isNaN(added.getTime()) ? inFull(added) : 'Unknown'],
        [
          'Colour',
          choice(
            one.colour,
            NOTE_COLOURS.map((name): Choice => [name, name.charAt(0).toUpperCase() + name.slice(1)]),
            colour =>
              void sheets.change(doc => {
                changeNote(doc, one.id, { colour });
              }),
            sheets.locked,
          ),
        ],
        ...(one.of
          ? ([
              ['Shows', shows?.name ?? 'A document that is gone'],
              ...(shows
                ? [
                    [
                      '',
                      {
                        action: 'Open document',
                        icon: 'doc',
                        run: () => {
                          host.shell.openDoc(shows);
                        },
                      },
                    ],
                  ]
                : []),
            ] as PropGroup[1])
          : ([
              [
                'Text',
                typed(
                  one.text,
                  text =>
                    void sheets.change(doc => {
                      changeNote(doc, one.id, { text });
                    }),
                  sheets.locked,
                  true,
                ),
              ],
            ] as PropGroup[1])),
      ],
    ],
  ];
}

const sheetOf =
  (language: StructureLanguage, host: ToolHost) =>
  (doc: DeepReadonly<Doc>, id: string, sheets: Sheets<Doc>): PropSheet | null => {
    const { change, locked, item } = sheets;
    const arrow = relationOf(doc, id);
    if (arrow) {
      const [from, to] = [elementOf(doc, arrow.from), elementOf(doc, arrow.to)];
      const attach = (which: 'from' | 'to', one: DeepReadonly<StructureElement>, now: string | undefined) =>
        choice(
          now ?? '',
          anchorChoices(one),
          anchor =>
            void change(d => {
              reconnect(d, id, which, { id: one.id, ...(anchor ? { anchor } : {}) });
            }),
          locked,
        );
      return {
        icon: 'relation',
        title: `${from ? calledOf(from) : 'Nothing'} → ${to ? calledOf(to) : 'Nothing'}`,
        subtitle: 'Relation',
        groups: [
          [
            'Relation',
            [
              [
                'Label',
                typed(
                  arrow.label ?? '',
                  label =>
                    void change(d => {
                      relabel(d, id, label);
                    }),
                  locked,
                ),
              ],
              ['From', from ? calledOf(from) : 'Nothing'],
              ...(from ? ([['Leaves at', attach('from', from, arrow.fromAnchor)]] as PropGroup[1]) : []),
              ['To', to ? calledOf(to) : 'Nothing'],
              ...(to ? ([['Arrives at', attach('to', to, arrow.toAnchor)]] as PropGroup[1]) : []),
            ],
          ],
          !locked && [
            'Change',
            [
              [
                '',
                {
                  action: 'Turn round',
                  icon: 'relation',
                  run: () =>
                    void change(d => {
                      turn(d, id);
                    }),
                },
              ],
            ],
          ],
          removes(
            'relation',
            () =>
              void change(d => {
                removeAll(d, [id]);
              }, ''),
            locked,
          ),
        ],
      };
    }
    const one = elementOf(doc, id);
    if (!one) {
      return null;
    }
    const type = one.is === 'type' ? typesOf(host, item).of(one.type, one.file) : undefined;
    const size = (key: 'width' | 'height') =>
      typed(
        String(one[key]),
        text => {
          const value = Number(text);
          if (text.trim() && Number.isFinite(value)) {
            void change(d => {
              resizeElement(d, id, key === 'width' ? value : one.width, key === 'height' ? value : one.height);
            });
          }
        },
        locked,
      );
    const place = (key: 'x' | 'y') =>
      typed(
        String(one[key]),
        text => {
          const value = Number(text);
          if (text.trim() && Number.isFinite(value)) {
            void change(d => {
              moveElement(d, id, key === 'x' ? value - one.x : 0, key === 'y' ? value - one.y : 0);
            });
          }
        },
        locked,
      );
    const going = attached(doc, id).length;
    const word = one.is === 'type' ? 'from canvas' : one.is === 'note' ? 'note' : 'shape';
    return {
      icon: one.is === 'note' ? 'note' : 'canvas',
      ...(one.is === 'note' ? { colour: one.colour } : {}),
      title: one.is === 'note' && one.of ? (documentOf(host, one.of)?.name ?? 'Note') : calledOf(one),
      subtitle:
        one.is === 'type'
          ? `${language.name} ${type?.form ?? one.form}`
          : one.is === 'note'
            ? 'Note'
            : drawnAs(one).name,
      groups: [
        ...(one.is === 'type' ? typeGroups(language, host, sheets, one, type) : []),
        ...(one.is === 'figure' ? figureGroups(sheets, one) : []),
        ...noteGroups(host, sheets, one),
        [
          'Placement',
          [
            ['X', place('x')],
            ['Y', place('y')],
            ['Width', size('width')],
            ['Height', size('height')],
          ],
        ],
        removes(
          going
            ? `${word}${one.is === 'type' ? ', with' : ' and'} its ${going === 1 ? 'relation' : `${going} relations`}`
            : word,
          () =>
            void change(d => {
              removeAll(d, [id]);
            }, ''),
          locked,
        ),
      ],
    };
  };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith = (language: StructureLanguage, drawn: Drawn): Tool =>
  toolBy(host =>
    host.shell.editor<Doc>({
      View: given =>
        drawn.Structure({
          ...given,
          language,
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
      onto: 'the canvas',
      offers: offersOf(language, host, drawn),
      search: 'Search types and patterns',
      ways: WAYS,
      selection: { all: allOf, remove: removeAll },
      add: (doc, { entry, at, picked, item }) => {
        const moved = laidOut(doc).moved;
        return put(host, doc, item, entry, at && { x: at.x - moved.x, y: at.y - moved.y }, picked);
      },
      sheet: sheetOf(language, host),
    }),
  );

/* The canvas of a project, as the project's button Canvas shows it: the canvas in the folder of the project itself, or
   else the first one below it; and where the project has none, how one is made. */
export const ofProjectWith = (language: StructureLanguage, view: Tool, { Start }: Drawn): Tool => {
  const canvasOf = (host: ToolHost, project: Item): Item | undefined => {
    const own = project.children?.find(one => one.kind === language.kind);
    return (
      own ??
      host.hierarchy.ofKind(language.kind).find(one => {
        for (let at = one.parent; at; at = at.parent) {
          if (at.id === project.id) {
            return true;
          }
        }
        return false;
      })
    );
  };
  return (area, project, host) => {
    const canvas = canvasOf(host, project);
    if (canvas) {
      view(area, canvas, host);
      return;
    }
    const locked = !!host.hierarchy.lockedWhy(project);
    draw(
      area,
      h(Start, {
        higher: host.shell.higher(project),
        create: locked
          ? null
          : () => {
              void host.hierarchy.act(host.hierarchy.add(project, language.kind)).then(() => {
                host.shell.redraw({ view: true });
              });
            },
      }),
    );
  };
};

/* what is drawn while an arrow is: its curve to the pointer, from the end that stays, and which arrow is led elsewhere */
interface Banding {
  readonly d: string;
  readonly of?: string;
}

/* what Structure is drawn with (useStructure) */
export interface DrawnStructure {
  language: StructureLanguage;
  host: ToolHost;
  item: Item;
  doc: DeepReadonly<StructureDocument>;
  types: FoundTypes;
  locked: boolean;
  up: (() => void) | undefined;
  pick: (element: string) => void;
  plane: RefObject<HTMLDivElement | null>;
  shared: Presence | null;
  together: Together;
  looked: () => void;
  held: HeldSelect;
  relating: boolean;
  band: Banding | null;
  selecting: {
    ids: readonly string[];
    on: (element: string) => boolean;
    press: (element: string) => (event: PointerEvent) => void;
    band: (elements: readonly string[], adds: boolean) => void;
    key: (event: KeyboardEvent) => boolean;
  };
  renaming: string | null;
  renamingNow: RefObject<string | null>;
  rename: Dispatch<StateUpdater<string | null>>;
  labelTyped: (id: string, text: string) => void;
  keys: KeyScope;
  laid: {
    boxes: ReadonlyMap<string, Box>;
    curves: ReadonlyMap<string, Curve>;
    moved: Point;
    width: number;
    height: number;
  };
  placeOf: (x: number, y: number) => Point;
  findingOf: Map<string, string>;
  everything: (place: Point) => MenuEntry[];
  actions: (id: string) => MenuEntry[];
  connect: (event: PointerEvent, from: End) => void;
  pressEnd: (event: PointerEvent, id: string) => void;
  startOn: (id: string) => (event: PointerEvent) => void;
  resize: (event: PointerEvent, id: string) => void;
  open: (id: string) => void;
  notes: {
    menuOf: () => undefined;
    key: (event: KeyboardEvent) => boolean;
    commands: () => MenuEntry[];
    entries: (id: string) => MenuEntry[];
    press: (event: PointerEvent, id: string) => void;
    on: {
      edit: (id: string) => void;
      remove: (id: string) => void;
      colour: (id: string, colour: string) => void;
      tick: (id: string, box: number, checked: boolean) => void;
      input: (id: string, text: string) => void;
      key: (id: string, event: KeyboardEvent, field: HTMLTextAreaElement) => void;
      format: (
        id: string,
        what: 'bold' | 'italic' | 'underline' | 'check' | 'bullet' | 'in' | 'out',
        field: HTMLTextAreaElement,
      ) => void;
      done: (id: string) => void;
    };
    shownOf: (
      drawn: {
        note: {
          readonly id: string;
          readonly text: string;
          readonly colour: string;
          readonly author?: string;
          readonly addedAt?: string;
          readonly x: number;
          readonly y: number;
          readonly width: number;
          readonly height: number;
        };
        x: number;
        y: number;
        width: number;
        height: number;
      },
      now: Date,
    ) => StickyView;
    typeIn: (id: string, event: MouseEvent) => void;
  };
  boxOf: (id: string) => Box | undefined;
}

/* What Structure shows and what its events do, worked out before it is drawn. */
export function useStructure({
  language,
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
}: Shown<Doc> & { together: Together; language: StructureLanguage }): DrawnStructure {
  /* the document as it is drawn: while something is dragged, with it where the pointer has it */
  const [drawnDoc, live] = useLive<Doc>(kept);
  const doc: DeepReadonly<Doc> = drawnDoc ?? { elements: [], relations: [] };
  const [, again] = useState(0);
  const latest = useRef(item);
  latest.current = item;
  /* the types of the source come and change while the canvas shows, and the Toolbox and the Properties with them */
  useEffect(
    () =>
      watchTypes(
        language,
        host,
        () => latest.current,
        () => {
          again(times => times + 1);
          host.shell.redraw({ view: true, sheet: true });
        },
      ),
    [item.id],
  );
  useEffect(
    () =>
      together.watch(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  /* a Markdown document that a note shows comes later too */
  useEffect(
    () =>
      host.hierarchy.onArrive(() => {
        again(times => times + 1);
      }),
    [item.id],
  );
  const shared = together.presence();
  const types = typesOf(host, item);
  const plane = useRef<HTMLDivElement>(null);
  /* the figure or arrow whose label is typed in place, as it is this moment too: Enter ends it before the page is drawn
     again, and the blur of the field that follows then names nothing */
  const [renaming, rename] = useState<string | null>(null);
  const renamingNow = useRef<string | null>(null);
  renamingNow.current = renaming;
  const [band, drawBand] = useState<Banding | null>(null);
  const relating = way === RELATION && !locked;
  const held = useHeldSelect(() => ({
    way: way ?? '',
    locked,
    busy: !!renamingNow.current || band !== null,
    choose: to => choose?.(to),
  }));
  const selecting = selectingOf<Doc>(
    { picked, pick, change, locked },
    id =>
      elementOf(doc, id)
        ? {
            by: (d, dx, dy) => {
              moveElement(d, id, dx, dy);
            },
          }
        : undefined,
    { held, live, nudge: true },
  );
  useLayoutEffect(() => {
    const field = renaming ? plane.current?.querySelector<HTMLInputElement>('.ns-edit') : null;
    if (field && document.activeElement !== field) {
      field.focus();
      field.select();
    }
  });
  const no = locked ? 'The canvas cannot be changed.' : null;

  const laid = laidOut(doc);
  const { boxes, curves, moved } = laid;
  /* where the document places a point of the page */
  const placeOf = (x: number, y: number): Point => {
    const on = plane.current ? onPlane(plane.current, { x, y }) : { x: 0, y: 0 };
    return { x: Math.round(on.x - moved.x), y: Math.round(on.y - moved.y) };
  };

  /* what this page marked, told to the others while the canvas is shared: elements and arrows by their ids */
  useEffect(() => {
    if (shared) {
      together.report({ selection: [...selecting.ids] });
    }
  }, [!!shared, picked]);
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
        together.report({ view });
      }
    });
  };
  useEffect(looked, [!!shared]);

  /* what is wrong with the canvas is listed in the Problems window while it shows: in itself, and a type its source no
     longer has */
  const findings = [
    ...findingsOf(doc),
    ...(types.coming
      ? []
      : doc.elements.flatMap(one =>
          one.is === 'type' && !types.of(one.type, one.file)
            ? [{ id: one.id, message: missingSaid(one.type, one.file) }]
            : one.is === 'note' && one.of && !documentOf(host, one.of)
              ? [{ id: one.id, message: 'A note shows a Markdown document that is not in the project any more.' }]
              : [],
        )),
  ];
  const findingOf = new Map(findings.map(finding => [finding.id, finding.message]));
  const told = findings.map(finding => `${finding.id} ${finding.message}`).join('\n');
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => ({
        severity: 'warning',
        message: finding.message,
        select: () => {
          pick(finding.id);
        },
      })),
    );
  }, [item.id, told]);
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );

  /* changes the document and marks what the change answers; typing starts in what it added */
  const run = (operation: (d: Doc) => string, typing = false): void => {
    if (locked) {
      return;
    }
    let next = '';
    void change(
      d => void (next = operation(d)),
      () => next,
    ).then(() => {
      if (typing && next) {
        rename(next);
      }
    });
  };
  const offered = (): MenuEntry[] => {
    const entry = together.offer();
    return entry ? ['-', entry] : [];
  };

  /* the notes, as every canvas has them; one of a Markdown document shows the text of that file, and is written there */
  const selectedNote = selecting.ids.length === 1 ? elementOf(doc, selecting.ids[0]) : undefined;
  const markdownOf = (of: string): { item?: Item; text: string | undefined; fixed: boolean } => {
    const one = documentOf(host, of);
    if (!one) {
      return { text: '', fixed: true };
    }
    const text = host.hierarchy.doc<unknown>(one);
    return {
      item: one,
      text: text === undefined ? undefined : typeof text === 'string' ? text : '',
      fixed: !!host.hierarchy.lockedWhy(one) || !!host.hierarchy.unwritable(one),
    };
  };
  const sticky = useStickyNotes<Doc>({
    selected: selectedNote?.is === 'note' ? selectedNote.id : null,
    isSelected: selecting.on,
    pick: id => {
      pick(id ?? '');
    },
    change,
    mark: id => id,
    noteOf: id => {
      const one = elementOf(doc, id);
      return one?.is === 'note' ? one : undefined;
    },
    changeNote,
    removeNote: (d, id) => {
      removeAll(d, [id]);
    },
    sized: (width, height) => sized('note', width, height),
    locked,
    no: 'The canvas cannot be changed.',
    plane,
    menu: (entries, x, y) => {
      host.shell.menu(entries, x, y);
    },
    shows: (note): Partial<StickyView> => {
      const data = { item: note.id, el: note.id, move: note.id, node: note.id };
      const one = elementOf(doc, note.id);
      if (one?.is !== 'note' || !one.of) {
        return { data };
      }
      const { item: of, text, fixed } = markdownOf(one.of);
      return {
        data,
        text: text ?? '',
        coming: text === undefined,
        fileLocked: fixed,
        head: {
          shows: of ? ItemIcon({ host, item: of }) : h('i', null),
          title: of ? `${of.name}: its text is its own file` : 'The document is not in the project any more',
          name: of?.name ?? 'Missing document',
        },
      };
    },
    write: (id, text) => {
      const one = elementOf(doc, id);
      if (one?.is !== 'note' || !one.of) {
        return false;
      }
      const { item: of, text: from } = markdownOf(one.of);
      if (of) {
        void host.shell.editSeveral(() => [{ item: of, doc: text, from }], `Edit ${of.name}`);
      }
      return true;
    },
    drags: (id, event) => {
      startOn(id)(event);
    },
  });
  /* the menu of a note is that of every element, which the surface opens */
  const notes = {
    ...sticky,
    menuOf: () => undefined,
  };

  /* what can be done on the canvas beside its elements, at a place of the document */
  const everything = (place: Point): MenuEntry[] => [
    {
      label: 'Add Note',
      icon: 'note',
      disabled: no,
      action: () => {
        run(d => addNote(d, place, { author: host.shell.me() }));
      },
    },
    ...offered(),
  ];
  /* what can be done to an element or an arrow, for its context menu; to several that are selected, Delete */
  const actions = (id: string): MenuEntry[] => {
    if (selecting.ids.length > 1 && selecting.on(id)) {
      const all = selecting.ids;
      return [
        {
          label: `Delete ${all.length} Selected`,
          shortcut: KEYS.remove,
          icon: 'trash',
          disabled: no,
          action: () => {
            run(d => {
              removeAll(d, all);
              return '';
            });
          },
        },
        ...offered(),
      ];
    }
    const arrow = relationOf(doc, id);
    const one = elementOf(doc, id);
    if (!arrow && !one) {
      return [];
    }
    const going = one ? attached(doc, id).length : 0;
    const relabels: MenuEntry = {
      label: arrow ? 'Relabel' : 'Rename',
      shortcut: KEYS.rename,
      disabled: no,
      action: () => {
        rename(id);
      },
    };
    const file = one?.is === 'type' ? fileOf(host, item, one) : undefined;
    const shows = one?.is === 'note' ? documentOf(host, one.of) : undefined;
    return [
      ...(one?.is === 'type'
        ? [
            {
              label: `Open ${language.name} File`,
              shortcut: KEYS.open,
              icon: 'code',
              disabled: file ? null : 'The project has no item of its file',
              action: () => {
                if (file) {
                  host.shell.openDoc(file);
                }
              },
            } satisfies MenuEntry,
          ]
        : one?.is === 'note'
          ? [
              /* a note's own entries but its Delete, which this menu has for every element */
              ...sticky.entries(id).slice(0, 1),
              ...(shows
                ? [
                    {
                      label: 'Open Document',
                      icon: 'doc',
                      action: () => {
                        host.shell.openDoc(shows);
                      },
                    } satisfies MenuEntry,
                  ]
                : []),
            ]
          : [relabels]),
      ...(arrow
        ? [
            {
              label: 'Turn Round',
              icon: 'relation',
              disabled: no,
              action: () => {
                run(d => {
                  turn(d, id);
                  return id;
                });
              },
            } satisfies MenuEntry,
          ]
        : [host.links.entry(item, id, no)]),
      '-',
      {
        label: 'Delete',
        sub: going ? `With the ${going === 1 ? 'relation' : `${going} relations`} attached to it` : undefined,
        shortcut: KEYS.remove,
        icon: 'trash',
        disabled: no,
        action: () => {
          run(d => {
            removeAll(d, [id]);
            return '';
          });
        },
      },
      ...offered(),
    ];
  };
  const labelTyped = (id: string, text: string): void => {
    renamingNow.current = null;
    rename(null);
    const one = elementOf(doc, id);
    const was = one?.is === 'figure' ? one.label : (relationOf(doc, id)?.label ?? '');
    if (!locked && text.trim() !== was) {
      void change(d => {
        relabel(d, id, text);
      });
    }
  };
  const keys = canvasKeys({ selecting, actions, renaming, ways: WAYS, locked, choose });

  /* the end of an arrow under a point of the page: an element, at the anchor that is there where one is */
  const targetAt = (x: number, y: number): string | null => {
    const room = plane.current;
    return room && (thingAt(room, x, y, 'data-anchor') ?? thingAt(room, x, y, 'data-node'));
  };
  const endOf = (said: string): End => {
    const [id, anchor] = said.split(':');
    return anchor ? { id, anchor } : { id };
  };
  /* Follows the drag of an arrow from an end that stays to the pointer, and hands over the end it is let go on. */
  const lead = (
    event: PointerEvent,
    from: End,
    done: (to: End) => void,
    { turned = false, of, click }: { turned?: boolean; of?: string; click?: () => void } = {},
  ): void => {
    const room = plane.current;
    const one = elementOf(doc, from.id);
    const box = boxes.get(from.id);
    if (!room || !one || !box || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    room.closest<HTMLElement>('.surf')?.focus({ preventScroll: true });
    relate(event, event.currentTarget as HTMLElement, from.id, {
      targetAt,
      draw: at => {
        if (!at) {
          drawBand(null);
          held.ended();
          return;
        }
        const to = onPlane(room, at);
        const free: Box = { x: to.x, y: to.y, width: 0, height: 0 };
        const start: Attached = endAt(one, box, from.anchor, free);
        drawBand({ d: curveTo(start, to, turned), ...(of ? { of } : {}) });
      },
      done: target => {
        const to = endOf(target);
        if (to.id !== from.id) {
          done(to);
        }
      },
      ...(click ? { click } : {}),
    });
  };
  /* draws an arrow from an element, at an anchor of it where the drag started on one */
  const connect = (event: PointerEvent, from: End): void => {
    lead(
      event,
      from,
      to => {
        run(d => addRelation(d, from, to) || picked);
      },
      {
        click: () => {
          pick(from.id);
        },
      },
    );
  };
  /* leads an end of the selected arrow elsewhere */
  const pressEnd = (event: PointerEvent, id: string): void => {
    const arrow = relationOf(doc, id);
    const which = (event.target as Element).closest<HTMLElement>('[data-end]')?.dataset.end;
    if (!arrow || (which !== 'from' && which !== 'to')) {
      return;
    }
    const stays: End =
      which === 'from'
        ? { id: arrow.to, ...(arrow.toAnchor ? { anchor: arrow.toAnchor } : {}) }
        : { id: arrow.from, ...(arrow.fromAnchor ? { anchor: arrow.fromAnchor } : {}) };
    lead(
      event,
      stays,
      to => {
        run(d => {
          reconnect(d, id, which, to);
          return id;
        });
      },
      { turned: which === 'from', of: id },
    );
  };
  /* a press on an element: with Relation it starts an arrow, and otherwise selects it and moves what is selected */
  function startOn(id: string): (event: PointerEvent) => void {
    return event => {
      if (renamingNow.current === id) {
        return;
      }
      if (relating && !addsToSelection(event)) {
        connect(event, { id });
      } else {
        selecting.press(id)(event);
      }
    };
  }
  /* a drag of the corner of an element resizes it, drawn as it goes */
  const resize = (event: PointerEvent, id: string): void => {
    const room = plane.current;
    const one = elementOf(doc, id);
    if (!room || !one || locked || event.button) {
      return;
    }
    take(event);
    event.stopPropagation();
    event.preventDefault();
    const from = onPlane(room, { x: event.clientX, y: event.clientY });
    let size: { width: number; height: number } | undefined;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, now) => {
        if (!size && still(dx, dy)) {
          return;
        }
        const at = onPlane(room, { x: now.clientX, y: now.clientY });
        size = sized(one.is, one.width + at.x - from.x, one.height + at.y - from.y);
        if (live.doc) {
          const draft = structuredClone(live.doc) as Doc;
          resizeElement(draft, id, size.width, size.height);
          live.show(draft);
        }
      },
      up: () => {
        const to = size;
        if (!to) {
          return;
        }
        void change(d => {
          resizeElement(d, id, to.width, to.height);
        }, id).finally(() => {
          live.show(null);
        });
      },
      cancel: () => {
        live.show(null);
      },
    });
  };
  /* a double click opens the file of a type, and types in the label of a figure or an arrow */
  const open = (id: string): void => {
    const one = elementOf(doc, id);
    if (one?.is === 'type') {
      const file = fileOf(host, item, one);
      if (file) {
        host.shell.openDoc(file);
      }
    } else if (!locked) {
      rename(id);
    }
  };
  /* the box of what another marked, where it shows */
  const boxOf = (id: string): Box | undefined => {
    const box = boxes.get(id);
    if (box) {
      return box;
    }
    const curve = curves.get(id);
    return (
      curve && {
        x: Math.min(curve.start.x, curve.end.x),
        y: Math.min(curve.start.y, curve.end.y) - 6,
        width: Math.abs(curve.end.x - curve.start.x),
        height: Math.abs(curve.end.y - curve.start.y) + 12,
      }
    );
  };
  return {
    language,
    host,
    item,
    doc,
    types,
    locked,
    up,
    pick,
    plane,
    shared,
    together,
    looked,
    held,
    relating,
    band,
    selecting,
    renaming,
    renamingNow,
    rename,
    labelTyped,
    keys,
    laid,
    placeOf,
    findingOf,
    everything,
    actions,
    connect,
    pressEnd,
    startOn,
    resize,
    open,
    notes,
    boxOf,
  };
}
