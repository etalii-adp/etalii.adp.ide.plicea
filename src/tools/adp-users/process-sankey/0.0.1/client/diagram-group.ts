/* The colors of a Sankey diagram and the properties of the diagram as a whole. */
import {
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSwatches,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import type { SankeyDocument } from '../document';
import { drop } from '../../../../../core/platform/drop';
import { COLOURS, DEFAULT_COLOUR, PALETTE, flowColourOf, isHex } from '../format/operations';
import { nth, present } from '../../../../../core/platform/present';

export type Read = DeepReadonly<SankeyDocument>;
type Swatch = PropSwatches['swatches'][number];

/* a colour of a node or a flow: none, a word of the palette, or #rrggbb */
export function setColour(one: { color?: string }, colour: string): void {
  if (colour) {
    one.color = colour;
  } else {
    delete one.color;
  }
}
/* a text of a node or a flow: an empty one takes it away */
export function setText<K extends string>(one: Partial<Record<K, string>>, key: K, text: string): void {
  if (text.trim()) {
    one[key] = text.trim() as (typeof one)[K];
  } else {
    drop(one, key);
  }
}
/* the swatches of the palette, the first of which is none: what a node or a flow is drawn in where it states none */
export const swatchesOf = (none: string): Swatch[] => [
  ['', none, present(PALETTE[DEFAULT_COLOUR], 'PALETTE[DEFAULT_COLOUR]')],
  ...COLOURS.map((word): Swatch => [
    word,
    nth(word, 0).toUpperCase() + word.slice(1),
    present(PALETTE[word], 'PALETTE[word]'),
  ]),
];
/* the rows of a colour: a word of the palette to pick, and a colour of its own to type, both kept in color */
export function colourRows(
  colour: string | undefined,
  set: (colour: string) => unknown,
  locked: boolean,
  none: string,
): PropRow[] {
  const custom = colour && isHex(colour) ? colour : '';
  return [
    [
      'Colour',
      { swatch: custom ? '' : (colour ?? ''), swatches: swatchesOf(none), set: one => void set(one), lock: locked },
    ],
    [
      'Custom colour',
      {
        ...typed(
          custom,
          text => void (text.trim() === '' || isHex(text.trim()) ? set(text.trim()) : undefined),
          locked,
        ),
        hint: '#rrggbb',
      },
    ],
  ];
}
/* the keys of the whole diagram, shown with every node and flow: how a value is written, whose colour a flow takes,
   and how thick the diagram is drawn */
export function diagramGroup(doc: Read, { change, locked }: Sheets<SankeyDocument>): PropGroup {
  return [
    'Diagram',
    [
      [
        'Format',
        {
          ...typed(
            doc.format ?? '',
            text =>
              void change(doc => {
                setText(doc as { format?: string }, 'format', text);
              }),
            locked,
          ),
          hint: '{value} stands for the number, as €{value}M',
        },
      ],
      [
        'Flows take the colour of',
        choice(
          flowColourOf(doc),
          [
            ['target', 'The node they reach'],
            ['source', 'The node they leave'],
          ],
          to =>
            void change(doc => {
              if (to === 'source') {
                doc['flow-color'] = 'source';
              } else {
                delete doc['flow-color'];
              }
            }),
          locked,
        ),
      ],
      [
        'Thickness',
        numbered(
          doc.thickness === undefined ? '' : String(doc.thickness),
          value =>
            void change(doc => {
              const number = Number(value);
              if (value.trim() === '' || number === 1) {
                delete doc.thickness;
              } else if (Number.isFinite(number) && number >= 0.1 && number <= 10) {
                doc.thickness = number;
              }
            }),
          locked,
          { min: 0.1, max: 10, step: 0.25, hint: '1 where none is given' },
        ),
      ],
    ],
  ];
}
