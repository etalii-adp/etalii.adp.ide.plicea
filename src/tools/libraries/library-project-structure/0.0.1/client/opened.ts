/* What the canvas of a project's structure shows and what a person does on it, worked out before it is drawn: opened.tsx
   holds only what is drawn. The Toolbox offers the types found at and below the folder of the canvas, the shapes of
   UML and of flowcharts, the design patterns, and notes; what is dragged or double clicked is put on the canvas. An
   element is selected, moved, framed and removed as on every canvas, its corner resizes it, and an arrow is drawn from
   an anchor of one element to another element, or to an anchor of it; with the way Relation from anywhere on it. The
   Properties change what an element is shown as. */
import type { FigureElement, StructureDocument, StructureElement, TypeElement } from '../document';
import {
  type Choice,
  type DeepReadonly,
  type Doing,
  type Item,
  type MenuEntry,
  type Point,
  type Presence,
  type PropGroup,
  type Sheets,
  type Shown,
  type ToolHost,
  type ToolboxGroup,
  idsOf,
  relationWays,
  sought,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { StructureLanguage } from '../language';
import type { VNode } from 'preact';
import type { Figure } from '../definition';
import { type FoundDeclaration, typesOf } from './types';
import { FIGURES, figureName, figureOf, figureOfForm } from '../figures/figures';
import { addFigure, addNote, addType, drawnAs, moveElement, placeForNew, relabel, showAs } from '../operations';
import { anchorsOf } from './layout';
import { shortName } from '../source';

export type Doc = StructureDocument;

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
export const offersOf =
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
export function put(
  host: ToolHost,
  doc: Doc,
  canvas: Item,
  entry: string,
  at: Point | undefined,
  picked: string,
): string {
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
export const anchorChoices = (one: DeepReadonly<StructureElement>): Choice[] => [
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
export const documentOf = (host: ToolHost, of: string | undefined): Item | undefined =>
  of ? host.hierarchy.byId(of) : undefined;

/* what a type is in: as its source says it, or, where that has it no more, what its name says */
const namespaceOf = (one: DeepReadonly<TypeElement>, type: FoundDeclaration | undefined): string =>
  type?.namespace ?? one.type.replace(/(?:^|\.|::)[^.:/]+$/, '').replace(/^\.$/, '');
/* what the Properties show of a type: what the source says of it, and what it is shown as */
export function typeGroups(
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
/* The properties of a figure. */
export function figureGroups(sheets: Sheets<Doc>, one: DeepReadonly<FigureElement>): PropGroup[] {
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
