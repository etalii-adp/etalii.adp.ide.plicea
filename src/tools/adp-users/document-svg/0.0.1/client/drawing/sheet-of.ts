/* The properties of an SVG drawing and of what is chosen in it. */
import {
  type SvgDocument,
  type SvgNode,
  attribute,
  isGroup,
  kindOf,
  nameOf,
  ownMatrix,
  titleOf,
  viewOf,
} from '../../format/read';
import {
  type DeepReadonly,
  type Named,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  numbered,
  removes,
  typed,
} from '../../../../../../core/client/portal/tool/kit';
import type { SvgBox } from '../../document';
import { boxNow, readOf } from '../shared';
import { each, transformed } from '../../format/transform';
import { changeBy, lookGroups, textGroup } from '../properties';
import { type Box, angleOf, middleOf, moved, said, scaled, turned } from '../../format/matrix';
import { setAttributes, setId, setTitle, without } from '../../format/elements';
import { sizeOf } from '../../format/geometry';
import { distributed, fitted, setView } from '../../format/edit';
import { type Alignment, aligned } from '../../format/arrange';

/* the rows of where an element is, how large and how far it is turned */
function placeGroup(document: SvgDocument, node: SvgNode, sheets: Sheets<SvgBox>): PropGroup | false {
  const { locked } = sheets;
  const box = boxNow(document, node);
  const own = ownMatrix(document, node);
  if (!box) {
    return false;
  }
  const run = (m: Parameters<typeof each>[1]): void =>
    void changeBy(sheets, (text, named) => transformed(text, each([named.one(node.key)], m)), node.key);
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
                    (text, named) =>
                      setAttributes(text, named.one(node.key), { rx: Number(value) > 0 ? value : null, ry: null }),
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
              value => void changeBy(sheets, (text, named) => setTitle(text, named.one(element), value), element),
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
                  void changeBy(sheets, (text, named) => setId(text, named.one(element), id), id);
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
        () => void changeBy(sheets, (text, named) => without(text, [named.one(element)]), ''),
        locked,
      ),
    ],
  };
}

/* how several are lined up, each as something that is done */
const ALIGNMENTS: ReadonlyArray<readonly [Alignment, string]> = [
  ['left', 'Align left'],
  ['centre', 'Align center'],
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
/* the same boxes, by what their elements are called in the document a change is made of */
const boxesNow = (boxes: ReadonlyMap<string, Box>, named: Named): Map<string, Box> =>
  new Map(
    [...boxes].flatMap(([key, box]) => {
      const now = named.at(key);
      return now === undefined ? [] : [[now, box] as const];
    }),
  );
/** What lines elements up, for the Properties and the context menu alike. */
export const lineUps = (
  boxes: ReadonlyMap<string, Box>,
): ReadonlyArray<{ label: string; run: (text: string, named: Named) => string; least: number }> => [
  ...ALIGNMENTS.map(([to, label]) => ({
    label,
    run: (text: string, named: Named) => aligned(text, boxesNow(boxes, named), to),
    least: 1,
  })),
  { label: 'Same room across', run: (text, named) => distributed(text, boxesNow(boxes, named), true), least: 3 },
  { label: 'Same room down', run: (text, named) => distributed(text, boxesNow(boxes, named), false), least: 3 },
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
