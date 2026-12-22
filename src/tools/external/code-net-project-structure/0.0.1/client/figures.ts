/* The figures of the canvas: what a C# type and what a person puts beside it is drawn as. Each is a drawing described as
   Scribbles describes its shapes: forms in a box of 100 by 100, the anchors an arrow attaches to and the part a name is
   written in. The shapes of a flowchart are Scribbles' own; those of UML are here, and the design patterns are in
   patterns.ts. An element names its figure as <group>/<id>, so neither is ever changed. */
import {
  BOX_ANCHORS,
  anchorsAt,
  FLOWCHART,
  type Anchor,
  type Form,
  type Primitive,
} from '../../../../adp-users/knowledge-scribbles/0.0.1/public';
import type { TypeForm } from '../../../../libraries/library-dotnet/0.0.1/public';
import { PATTERNS } from './patterns';

/* an anchor, and what an arrow at it means, where the figure says more of it than its side */
export interface FigureAnchor extends Anchor {
  readonly means?: string;
}
export interface Figure extends Omit<Primitive, 'group' | 'anchors'> {
  readonly group: 'uml' | 'flowchart' | 'pattern';
  /* where it stands in its group, as Behavioral among the patterns, which the Toolbox finds it by too */
  readonly family: string;
  readonly anchors: readonly FigureAnchor[];
  /* what it is for, in one sentence */
  readonly about?: string;
  /* a box with a name over what it holds, with the word UML writes over the name of its sort */
  readonly holds?: { readonly said?: string };
  /* what a new one says, where that is not its name: nothing for one that is too small to say it */
  readonly says?: string;
}

const INSIDE = { x: 0.06, y: 0.06, width: 0.88, height: 0.88 };
/* the name of one that is too small to hold it is under it */
const UNDER = { x: -2, y: 1.05, width: 5, height: 0.8 };
const WHOLE: Form = { is: 'rect', x: 0, y: 0, width: 100, height: 100 };
const uml = (
  id: string,
  name: string,
  forms: readonly Form[],
  more: Partial<Pick<Figure, 'width' | 'height' | 'anchors' | 'text' | 'holds' | 'about' | 'says'>> = {},
): Figure => ({
  id,
  name,
  group: 'uml',
  family: 'UML',
  width: 130,
  height: 70,
  forms,
  anchors: BOX_ANCHORS,
  text: INSIDE,
  ...more,
});
/* a sort of type: a box of UML with its name over its members */
const sort = (id: string, name: string, said?: string): Figure =>
  uml(id, name, [WHOLE], { width: 190, height: 110, holds: said ? { said } : {} });

const UML: readonly Figure[] = [
  sort('class', 'Class'),
  sort('abstract-class', 'Abstract class', 'abstract'),
  sort('interface', 'Interface', 'interface'),
  sort('enum', 'Enum', 'enumeration'),
  sort('record', 'Record', 'record'),
  sort('struct', 'Struct', 'struct'),
  sort('delegate', 'Delegate', 'delegate'),
  uml('object', 'Object', [WHOLE, { is: 'line', x1: 20, y1: 72, x2: 80, y2: 72 }], {
    about: 'One instance of a class, underlined as UML writes it.',
  }),
  uml(
    'package',
    'Package',
    [
      { is: 'rect', x: 0, y: 0, width: 42, height: 20 },
      { is: 'rect', x: 0, y: 20, width: 100, height: 80 },
    ],
    {
      width: 160,
      height: 100,
      anchors: anchorsAt([0.5, 0.2], [1, 0.6], [0.5, 1], [0, 0.6]),
      text: { x: 0.06, y: 0.26, width: 0.88, height: 0.68 },
    },
  ),
  uml(
    'component',
    'Component',
    [
      { is: 'rect', x: 6, y: 0, width: 94, height: 100 },
      { is: 'rect', x: 0, y: 20, width: 14, height: 18 },
      { is: 'rect', x: 0, y: 60, width: 14, height: 18 },
    ],
    {
      anchors: anchorsAt([0.53, 0], [1, 0.5], [0.53, 1], [0.06, 0.5]),
      text: { x: 0.18, y: 0.06, width: 0.76, height: 0.88 },
    },
  ),
  uml(
    'node',
    'Node',
    [
      { is: 'polygon', points: [0, 18, 12, 0, 100, 0, 88, 18] },
      { is: 'polygon', points: [88, 18, 100, 0, 100, 82, 88, 100] },
      { is: 'rect', x: 0, y: 18, width: 88, height: 82 },
    ],
    {
      height: 80,
      anchors: anchorsAt([0.56, 0], [1, 0.41], [0.44, 1], [0, 0.59]),
      text: { x: 0.05, y: 0.24, width: 0.78, height: 0.7 },
    },
  ),
  uml(
    'actor',
    'Actor',
    [
      { is: 'ellipse', cx: 50, cy: 13, rx: 16, ry: 12 },
      { is: 'line', x1: 50, y1: 25, x2: 50, y2: 52 },
      { is: 'line', x1: 18, y1: 34, x2: 82, y2: 34 },
      { is: 'line', x1: 50, y1: 52, x2: 22, y2: 76 },
      { is: 'line', x1: 50, y1: 52, x2: 78, y2: 76 },
    ],
    {
      width: 80,
      height: 110,
      anchors: anchorsAt([0.5, 0.01], [0.82, 0.31], [0.5, 1], [0.18, 0.31]),
      text: { x: 0, y: 0.78, width: 1, height: 0.22 },
    },
  ),
  uml('use-case', 'Use case', [{ is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 }], {
    text: { x: 0.14, y: 0.16, width: 0.72, height: 0.68 },
  }),
  uml('state', 'State', [{ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.28 }], { height: 54 }),
  uml('activity', 'Activity', [{ is: 'rect', x: 0, y: 0, width: 100, height: 100, round: 0.5 }], {
    height: 50,
    text: { x: 0.14, y: 0.08, width: 0.72, height: 0.84 },
  }),
  uml('initial', 'Initial state', [{ is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50, paint: 'line' }], {
    width: 26,
    height: 26,
    text: UNDER,
    says: '',
  }),
  uml(
    'final',
    'Final state',
    [
      { is: 'ellipse', cx: 50, cy: 50, rx: 50, ry: 50 },
      { is: 'ellipse', cx: 50, cy: 50, rx: 28, ry: 28, paint: 'line' },
    ],
    { width: 30, height: 30, text: UNDER, says: '' },
  ),
  uml('fork', 'Fork or join', [{ ...WHOLE, paint: 'line' }], {
    width: 130,
    height: 10,
    text: { x: 0, y: 1.1, width: 1, height: 2 },
    says: '',
  }),
  uml('send-signal', 'Send signal', [{ is: 'polygon', points: [0, 0, 84, 0, 100, 50, 84, 100, 0, 100] }], {
    height: 54,
    text: { x: 0.06, y: 0.06, width: 0.76, height: 0.88 },
  }),
  uml('receive-signal', 'Receive signal', [{ is: 'polygon', points: [0, 0, 100, 0, 100, 100, 0, 100, 16, 50] }], {
    height: 54,
    anchors: anchorsAt([0.5, 0], [1, 0.5], [0.5, 1], [0.16, 0.5]),
    text: { x: 0.2, y: 0.06, width: 0.74, height: 0.88 },
  }),
];

/** Every figure, in the order the Toolbox shows them. */
export const FIGURES: readonly Figure[] = [
  ...UML,
  ...FLOWCHART.map((shape): Figure => ({
    ...shape,
    group: 'flowchart',
    family: 'Flowchart',
    ...(shape.id === 'connector' ? { says: 'A' } : {}),
  })),
  ...PATTERNS,
];
export const figureName = (figure: Pick<Figure, 'group' | 'id'>): string => `${figure.group}/${figure.id}`;
const byName = new Map(FIGURES.map(figure => [figureName(figure), figure]));
export const figureOf = (name: string): Figure | undefined => byName.get(name);

/** What a type is drawn as where nobody chose another visual: the box UML has for its form. */
export const figureOfForm = (form: TypeForm): string => `uml/${form}`;
/** The figure an unknown name is drawn as, so that what a newer version wrote still shows. */
export const PLAIN = 'flowchart/process';
