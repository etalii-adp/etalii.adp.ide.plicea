/* What the Properties say of what is selected on an SVG drawing, and change there: what it is called and its id, what a
   text says and in which letters, where it is and how large, how far it is turned, its fill, its line and how much shows
   through; of several the look they get together and how they line up; and of the drawing itself its size and the part
   of the plane it shows. */
import {
  choice,
  numbered,
  removes,
  slid,
  typed,
  type Choice,
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type PropSwatches,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import type { SvgBox } from '../document';
import {
  aligned,
  distributed,
  fitted,
  setAttributes,
  setId,
  setStyle,
  setText,
  setTitle,
  setView,
  without,
  type Alignment,
} from '../format/edit';
import { linesOf, sizeOf } from '../format/geometry';
import { angleOf, middleOf, moved, said, scaled, turned, type Box } from '../format/matrix';
import {
  attribute,
  isGroup,
  kindOf,
  nameOf,
  ownMatrix,
  titleOf,
  valueOf,
  viewOf,
  type SvgDocument,
  type SvgNode,
} from '../format/read';
import { isPaint, lengthOf } from '../format/style';
import { each, transformed } from '../format/transform';
import { boxNow, readOf, saidOf } from './shared';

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
export function changeBy(sheets: Changes, operation: (text: string) => string, pick?: string): Promise<void> {
  return sheets
    .change(box => {
      box.text = operation(box.text);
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
function lookGroups(
  document: SvgDocument,
  nodes: readonly SvgNode[],
  sheets: Sheets<SvgBox>,
): Array<PropGroup | false> {
  const { locked } = sheets;
  const keys = nodes.map(node => node.key);
  const pick = keys.join(' ');
  const of = (property: string): { value: string; differs: boolean } =>
    shared(nodes.map(node => valueOf(document, node, property)));
  const run = (operation: (text: string) => string): void => void changeBy(sheets, operation, pick);
  const set = (property: string, value: string | null): void => {
    run(text => setStyle(text, keys, { [property]: value }));
  };
  const setPaint = (property: string, value: string | null): void => {
    run(text => {
      if (value !== null && !isPaint(value)) {
        throw new Error(`"${value}" is no colour. Type a name, as teal, or a value, as #0d9488.`);
      }
      return setStyle(text, keys, { [property]: value });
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
function textGroup(document: SvgDocument, node: SvgNode, sheets: Sheets<SvgBox>): PropGroup {
  const { locked } = sheets;
  const of = (property: string): string => valueOf(document, node, property);
  const set = (property: string, value: string | null): void =>
    void changeBy(sheets, text => setStyle(text, [node.key], { [property]: value }), node.key);
  const font = of('font-family');
  const bold = of('font-weight') === 'bold' || Number(of('font-weight')) >= 600;
  return [
    'Text',
    [
      [
        'Text',
        typed(
          linesOf(node).join('\n'),
          value => void changeBy(sheets, text => setText(text, node.key, value), node.key),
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

/* the rows of where an element is, how large and how far it is turned */
function placeGroup(document: SvgDocument, node: SvgNode, sheets: Sheets<SvgBox>): PropGroup | false {
  const { locked } = sheets;
  const box = boxNow(document, node);
  const own = ownMatrix(document, node);
  if (!box) {
    return false;
  }
  const run = (m: Parameters<typeof each>[1]): void =>
    void changeBy(sheets, text => transformed(text, each([node.key], m)), node.key);
  const number = (value: string, was: number, by: (to: number) => Parameters<typeof each>[1]): void => {
    const to = Number(value);
    if (value !== '' && Number.isFinite(to) && Math.abs(to - was) > 1e-6) {
      run(by(to));
    }
  };
  const place = (label: string, was: number, by: (to: number) => Parameters<typeof each>[1]): PropRow => [
    label,
    numbered(
      said(was, 2),
      value => {
        number(value, was, by);
      },
      locked,
      { step: 1 },
    ),
  ];
  const size = (label: string, was: number, by: (factor: number) => Parameters<typeof each>[1]): PropRow[] =>
    was
      ? [
          [
            label,
            numbered(
              said(was, 2),
              value => {
                if (Number(value) > 0) {
                  number(value, was, to => by(to / was));
                }
              },
              locked,
              { min: 0, step: 1 },
            ),
          ],
        ]
      : [];
  const corner = { x: box.x, y: box.y };
  const angle = own ? angleOf(own) : 0;
  return [
    'Place',
    [
      place('Left', box.x, to => moved(to - box.x, 0)),
      place('Top', box.y, to => moved(0, to - box.y)),
      ...size('Width', box.width, factor => scaled(factor, 1, corner)),
      ...size('Height', box.height, factor => scaled(1, factor, corner)),
      [
        'Turned',
        numbered(
          said(angle, 1),
          value => {
            number(value || '0', angle, to => turned(to - angle, middleOf(box)));
          },
          locked,
          { step: 15, unit: '°' },
        ),
      ],
      ...(node.local === 'rect'
        ? ([
            [
              'Corners',
              numbered(
                attribute(node, 'rx') ?? attribute(node, 'ry') ?? '',
                value =>
                  void changeBy(
                    sheets,
                    text => setAttributes(text, node.key, { rx: Number(value) > 0 ? value : null, ry: null }),
                    node.key,
                  ),
                locked,
                { min: 0, step: 1, hint: '0' },
              ),
            ],
          ] as PropRow[])
        : []),
    ],
  ];
}

/* the sheet of the drawing itself */
function drawingSheet(document: SvgDocument, root: SvgNode, sheets: Sheets<SvgBox>): PropSheet {
  const { locked } = sheets;
  const view = viewOf(root);
  const size = sizeOf(root);
  const run = (operation: (text: string) => string): void => void changeBy(sheets, operation, root.key);
  const side = (label: string, name: keyof Box, least?: number): PropRow => [
    label,
    numbered(
      said(view[name], 2),
      value => {
        if (value !== '' && Number.isFinite(Number(value))) {
          run(text => setView(text, { ...view, [name]: Number(value) }));
        }
      },
      locked,
      { step: 1, ...(least === undefined ? {} : { min: least }) },
    ),
  ];
  return {
    icon: 'line-curve',
    colour: 'purple',
    title: titleOf(root) || sheets.item.name,
    subtitle: 'The drawing itself',
    groups: [
      [
        'Drawing',
        [
          [
            'Title',
            typed(
              titleOf(root),
              value => {
                run(text => setTitle(text, root.key, value));
              },
              locked,
            ),
          ],
          ['Shown elsewhere as', `${said(size.width, 1)} × ${said(size.height, 1)} pixels`],
          ['Elements', String([...document.byKey.values()].filter(one => one.drawn && one.parent).length)],
        ],
      ],
      ['Page', [side('Width', 'width', 0), side('Height', 'height', 0), side('Left', 'x'), side('Top', 'y')]],
      !locked && [
        'Change',
        [
          [
            '',
            {
              action: 'Fit the page to what is drawn',
              icon: 'target',
              run: () => {
                run(text => fitted(text, undefined, Math.max(view.width, view.height) / 50));
              },
            },
          ],
        ],
      ],
    ],
  };
}

const ICONS: Readonly<Record<string, string>> = {
  text: 'text-label',
  path: 'line-curve',
  line: 'line-straight',
  g: 'folder',
};
/** The sheet of an element, or of the drawing itself, by its key; none for anything else. */
export function sheetOf(doc: DeepReadonly<SvgBox>, element: string, sheets: Sheets<SvgBox>): PropSheet | null {
  const { document } = readOf(doc.text);
  const node = document.byKey.get(element);
  if (!node?.drawn || document.fault) {
    return null;
  }
  if (!node.parent) {
    return drawingSheet(document, node, sheets);
  }
  const { locked } = sheets;
  return {
    icon: ICONS[node.local] ?? 'line-curve',
    colour: 'purple',
    title: nameOf(node),
    subtitle: kindOf(node),
    groups: [
      [
        'Element',
        [
          [
            'Name',
            typed(
              titleOf(node),
              value => void changeBy(sheets, text => setTitle(text, element, value), element),
              locked,
            ),
          ],
          [
            'Id',
            typed(
              node.id ?? '',
              value => {
                const id = value.trim();
                if (id && id !== node.id) {
                  void changeBy(sheets, text => setId(text, element, id), id);
                }
              },
              locked,
            ),
          ],
          ...(isGroup(node) ? ([['Holds', String(node.children.filter(one => one.drawn).length)]] as PropRow[]) : []),
        ],
      ],
      node.local === 'text' && textGroup(document, node, sheets),
      placeGroup(document, node, sheets),
      ...lookGroups(document, [node], sheets),
      removes(
        `the ${kindOf(node).toLowerCase()}`,
        () => void changeBy(sheets, text => without(text, [element]), ''),
        locked,
      ),
    ],
  };
}

/* how several are lined up, each as something that is done */
const ALIGNMENTS: ReadonlyArray<readonly [Alignment, string]> = [
  ['left', 'Align left'],
  ['centre', 'Align centre'],
  ['right', 'Align right'],
  ['top', 'Align top'],
  ['middle', 'Align middle'],
  ['bottom', 'Align bottom'],
];
/** The boxes of some elements, by their keys. */
export function boxesOf(document: SvgDocument, keys: readonly string[]): Map<string, Box> {
  return new Map(
    keys.flatMap(key => {
      const node = document.byKey.get(key);
      const box = node && boxNow(document, node);
      return box ? [[key, box] as const] : [];
    }),
  );
}
/** What lines elements up, for the Properties and the context menu alike. */
export const lineUps = (
  boxes: ReadonlyMap<string, Box>,
): ReadonlyArray<{ label: string; run: (text: string) => string; least: number }> => [
  ...ALIGNMENTS.map(([to, label]) => ({ label, run: (text: string) => aligned(text, boxes, to), least: 1 })),
  { label: 'Same room across', run: (text: string) => distributed(text, boxes, true), least: 3 },
  { label: 'Same room down', run: (text: string) => distributed(text, boxes, false), least: 3 },
];
/** The groups for several selected at once: what they look like together, and how they line up. */
export function severalOf(
  doc: DeepReadonly<SvgBox>,
  elements: readonly string[],
  sheets: Sheets<SvgBox>,
): Array<PropGroup | false> {
  const { document } = readOf(doc.text);
  const nodes = elements.flatMap(key => document.byKey.get(key) ?? []).filter(node => node.parent);
  const boxes = boxesOf(
    document,
    nodes.map(node => node.key),
  );
  return [
    ...lookGroups(document, nodes, sheets),
    !sheets.locked && [
      'Line up',
      lineUps(boxes)
        .filter(one => nodes.length >= one.least)
        .map(one => [
          '',
          { action: one.label, icon: 'move', run: () => void changeBy(sheets, one.run, elements.join(' ')) },
        ]),
    ],
  ];
}
