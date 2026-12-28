/* What the Properties say of what is selected on an SVG drawing, and change there: what it is called and its id, what a
   text says and in which letters, where it is and how large, how far it is turned, its fill, its line and how much shows
   through; of several the look they get together and how they line up; and of the drawing itself its size and the part
   of the plane it shows. */
import {
  type Choice,
  type Named,
  type PropGroup,
  type PropRow,
  type PropSwatches,
  type Sheets,
  choice,
  numbered,
  slid,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { SvgBox } from '../document';
import { saidOf } from './shared';
import { type SvgDocument, type SvgNode, valueOf } from '../format/read';
import { setStyle, setText } from '../format/elements';
import { isPaint, lengthOf } from '../format/style';
import { said } from '../format/matrix';
import { linesOf } from '../format/geometry';

/* the colours that are picked with a click; any other is typed */
const PALETTE: ReadonlyArray<readonly [css: string, name: string]> = [
  ['#111827', 'Black'],
  ['#6b7280', 'Grey'],
  ['#d1d5db', 'Light grey'],
  ['#ffffff', 'White'],
  ['#dc2626', 'Red'],
  ['#ea580c', 'Orange'],
  ['#fbbf24', 'Yellow'],
  ['#16a34a', 'Green'],
  ['#0d9488', 'Teal'],
  ['#2563eb', 'Blue'],
  ['#93c5fd', 'Light blue'],
  ['#1e3a8a', 'Dark blue'],
  ['#7c3aed', 'Purple'],
  ['#db2777', 'Pink'],
];
/* how no paint shows among them: a line across */
const NO_PAINT = 'linear-gradient(to top right, transparent 46%, var(--red) 46% 54%, transparent 54%)';
const DASHES: readonly Choice[] = [
  ['none', 'Solid'],
  ['4 2', 'Dashed'],
  ['1 2', 'Dotted'],
  ['6 2 1 2', 'Dash and dot'],
];
const ANCHORS: readonly Choice[] = [
  ['start', 'Left'],
  ['middle', 'Centre'],
  ['end', 'Right'],
];
const FONTS: readonly Choice[] = [
  ['', 'The browser\u2019s own'],
  ['sans-serif', 'Sans serif'],
  ['serif', 'Serif'],
  ['monospace', 'Monospace'],
  ['Arial, Helvetica, sans-serif', 'Arial'],
  ['Georgia, serif', 'Georgia'],
  ['"Times New Roman", Times, serif', 'Times New Roman'],
  ['Verdana, sans-serif', 'Verdana'],
  ['"Courier New", Courier, monospace', 'Courier New'],
];

type Changes = Pick<Sheets<SvgBox>, 'host' | 'item' | 'change'>;
/** Changes a drawing by an operation on its text, as one step of Undo; what refuses it is said in the Problems. */
export function changeBy(
  sheets: Changes,
  operation: (text: string, named: Named) => string,
  pick?: string,
): Promise<void> {
  return sheets
    .change((box, named) => {
      box.text = operation(box.text, named);
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}

/* one value of several things, and whether they differ in it */
function shared(values: readonly string[]): { value: string; differs: boolean } {
  const [first = ''] = values;
  return { value: first, differs: values.some(one => one !== first) };
}
/* the rows of a paint: a colour to pick, and any other to type */
function paintRows(
  label: string,
  property: 'fill' | 'stroke',
  now: { value: string; differs: boolean },
  set: (property: string, value: string | null) => void,
  locked: boolean,
): PropRow[] {
  const picked = now.value.toLowerCase();
  const swatches: PropSwatches = {
    swatch: now.differs ? '' : picked,
    swatches: [
      ['none', `No ${label.toLowerCase()}`, NO_PAINT],
      ...PALETTE.map(([css, name]) => [css, name, css] as const),
    ],
    set: value => {
      set(property, value);
    },
    lock: locked,
    differs: now.differs,
  };
  return [
    [label, swatches],
    [
      `${label} value`,
      {
        ...typed(
          now.differs ? '' : now.value,
          value => {
            set(property, value.trim() || null);
          },
          locked,
        ),
        differs: now.differs,
        hint: '#rrggbb',
      },
    ],
  ];
}

/* the rows of what some elements look like: their fill, their line and how much shows through */
export function lookGroups(
  document: SvgDocument,
  nodes: readonly SvgNode[],
  sheets: Sheets<SvgBox>,
): Array<PropGroup | false> {
  const { locked } = sheets;
  const keys = nodes.map(node => node.key);
  const pick = keys.join(' ');
  const of = (property: string): { value: string; differs: boolean } =>
    shared(nodes.map(node => valueOf(document, node, property)));
  const run = (operation: (text: string, named: Named) => string): void => void changeBy(sheets, operation, pick);
  const set = (property: string, value: string | null): void => {
    run((text, named) => setStyle(text, named.all(keys), { [property]: value }));
  };
  const setPaint = (property: string, value: string | null): void => {
    run((text, named) => {
      if (value !== null && !isPaint(value)) {
        throw new Error(`"${value}" is no colour. Type a name, as teal, or a value, as #0d9488.`);
      }
      return setStyle(text, named.all(keys), { [property]: value });
    });
  };
  const width = of('stroke-width');
  const dashes = of('stroke-dasharray');
  const opacity = of('opacity');
  const painted = nodes.some(node => node.local !== 'image');
  /* the dashes are as long as the line is wide */
  const wide = lengthOf(width.value) ?? 1;
  const pattern = (value: string): string =>
    value === 'none'
      ? value
      : value
          .split(' ')
          .map(one => said(Number(one) * wide, 2))
          .join(' ');
  const known = DASHES.map(([value, label]): Choice => [pattern(value), label]);
  const isKnown = known.some(([value]) => value === dashes.value);
  return [
    painted && ['Fill', paintRows('Fill', 'fill', of('fill'), setPaint, locked)],
    painted && [
      'Line',
      [
        ...paintRows('Line', 'stroke', of('stroke'), setPaint, locked),
        [
          'Width',
          {
            ...numbered(
              said(wide, 3),
              value => {
                set('stroke-width', value === '' ? null : value);
              },
              locked,
              { min: 0, step: 0.5 },
            ),
            differs: width.differs,
          },
        ],
        [
          'Dashes',
          {
            ...choice(
              dashes.value,
              isKnown ? known : [...known, [dashes.value, dashes.value]],
              value => {
                set('stroke-dasharray', value === 'none' ? null : value);
              },
              locked,
            ),
            differs: dashes.differs,
          },
        ],
      ],
    ],
    [
      'Opacity',
      [
        [
          'Opacity',
          slid(
            Math.round(Number.parseFloat(opacity.value) * (opacity.value.endsWith('%') ? 1 : 100)),
            0,
            100,
            1,
            value => {
              set('opacity', value === 100 ? null : said(value / 100, 2));
            },
            locked,
            { unit: '%' },
          ),
        ],
      ],
    ],
  ];
}

/* the rows of a text: what it says and in which letters */
export function textGroup(document: SvgDocument, node: SvgNode, sheets: Sheets<SvgBox>): PropGroup {
  const { locked } = sheets;
  const of = (property: string): string => valueOf(document, node, property);
  const set = (property: string, value: string | null): void =>
    void changeBy(sheets, (text, named) => setStyle(text, [named.one(node.key)], { [property]: value }), node.key);
  const font = of('font-family');
  const bold = of('font-weight') === 'bold' || Number(of('font-weight')) >= 600;
  return [
    'Text',
    [
      [
        'Text',
        typed(
          linesOf(node).join('\n'),
          value => void changeBy(sheets, (text, named) => setText(text, named.one(node.key), value), node.key),
          locked,
          true,
        ),
      ],
      [
        'Font',
        choice(
          font,
          FONTS.some(([value]) => value === font) ? FONTS : [...FONTS, [font, font]],
          value => {
            set('font-family', value || null);
          },
          locked,
        ),
      ],
      [
        'Size',
        numbered(
          said(lengthOf(of('font-size')) ?? 16, 2),
          value => {
            set('font-size', value === '' ? null : value);
          },
          locked,
          { min: 0, step: 1 },
        ),
      ],
      [
        'Bold',
        {
          field: bold ? 'true' : '',
          tick: true,
          lock: locked,
          set: value => {
            set('font-weight', value ? 'bold' : null);
          },
        },
      ],
      [
        'Italic',
        {
          field: of('font-style') === 'italic' ? 'true' : '',
          tick: true,
          lock: locked,
          set: value => {
            set('font-style', value ? 'italic' : null);
          },
        },
      ],
      [
        'Alignment',
        choice(
          of('text-anchor'),
          ANCHORS,
          value => {
            set('text-anchor', value === 'start' ? null : value);
          },
          locked,
        ),
      ],
    ],
  ];
}
