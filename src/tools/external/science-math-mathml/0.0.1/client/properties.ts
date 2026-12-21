/* What the Properties say of what is selected on a sheet of mathematics, and change there (etalii.adp spec 121,
   FR-036, FR-037): of a card its label, whether it is numbered or a definition, its place and its frame; of a step its
   formula as linear text (typed there, it is read back into the formula), its justification and its MathML; of an item
   of a formula (selected while typing) its text and the presentation MathML gives it: its variant, colour, background,
   size, for an operator its form, stretchiness, spacing and limits, for a fraction its line, for a table its alignment
   and lines, and its intent; of a frame its title, whether it is collapsed and its size. Every change is one step of
   Undo, and a property left at its default is not written. */
import {
  choice,
  numbered,
  typed,
  type Choice,
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
} from '../../../../../core/client/common/tool/kit';
import type { MmlBox } from '../document';
import { edited, formulaFrom, withAttribute } from '../format/edit';
import {
  cardOf,
  framed,
  itemXml,
  labelsOf,
  linearOf,
  moved,
  pathOfKey,
  removed,
  rowAt,
  stepOf,
  withCardMarks,
  withFormula,
  withFrame,
  withWhy,
  type Item,
  type Sheet,
} from '../../../../libraries/library-math/0.0.1/public';
import { partsOfKey, readOf, saidOf } from './shared';
import { present } from '../../../../../core/platform/present';

type Falsy = false | null | undefined | '' | 0;

const YES_NO: readonly Choice[] = [
  ['', 'No'],
  ['yes', 'Yes'],
];
const VARIANTS: readonly Choice[] = [
  ['', 'As usual'],
  ['normal', 'Upright'],
  ['italic', 'Italic'],
  ['bold', 'Bold'],
  ['bold-italic', 'Bold italic'],
  ['double-struck', 'Double-struck (ℝ)'],
  ['script', 'Script'],
  ['fraktur', 'Fraktur'],
  ['sans-serif', 'Sans-serif'],
  ['monospace', 'Monospace'],
];
const FORMS: readonly Choice[] = [
  ['', 'As placed'],
  ['prefix', 'Prefix'],
  ['infix', 'Infix'],
  ['postfix', 'Postfix'],
];
const TRUTH: readonly Choice[] = [
  ['', 'As usual'],
  ['true', 'Yes'],
  ['false', 'No'],
];
const ALIGNS: readonly Choice[] = [
  ['', 'Centre'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['left right', 'Left, right'],
  ['right left', 'Right, left'],
];
const LINES: readonly Choice[] = [
  ['', 'None'],
  ['solid', 'Solid'],
  ['dashed', 'Dashed'],
];

/** Changes a sheet by an operation, as one step of Undo; what refuses it is said in the Problems. */
export function changeBy(
  sheets: Pick<Sheets<MmlBox>, 'host' | 'item' | 'change'>,
  operation: (sheet: Sheet) => Sheet,
  pick?: string,
): Promise<void> {
  return sheets
    .change(box => {
      box.text = edited(box.text, sheet => ({ sheet: operation(sheet) })).text;
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}

/* what an item is, in words */
const itemSaid = (item: Item): string =>
  item.kind === 'token'
    ? `${{ mi: 'Identifier', mn: 'Number', mo: 'Operator', mtext: 'Text', ms: 'String', mspace: 'Space' }[item.tag]} ${item.text}`
    : item.kind === 'raw'
      ? `${item.name}, kept as written`
      : `${present(item.shape[0], 'item.shape[0]').toUpperCase()}${item.shape.slice(1)}`;

/** The sheet of a card, a step, a frame or an item of a formula, by its key; none for anything else. */
export function sheetOf(doc: DeepReadonly<MmlBox>, element: string, sheets: Sheets<MmlBox>): PropSheet | null {
  const { read } = readOf(doc.text);
  const sheet = read.sheet;
  const { locked } = sheets;
  const run = (operation: (sheet: Sheet) => Sheet, pick = element): void => void changeBy(sheets, operation, pick);
  const part = partsOfKey(element);
  if (part) {
    return itemSheet(sheet, part, sheets);
  }
  const card = cardOf(sheet, element);
  if (card) {
    const label = labelsOf(sheet).get(card.id);
    return {
      icon: 'sigma',
      colour: 'indigo',
      title: label ?? 'Card',
      subtitle: `${card.steps.length} step${card.steps.length === 1 ? '' : 's'}`,
      groups: [
        [
          'Card',
          [
            [
              'Label',
              typed(
                card.label ?? '',
                value => {
                  run(now => withCardMarks(now, card.id, { label: value.trim() || null }));
                },
                locked,
              ),
            ],
            [
              'Numbered',
              choice(
                card.numbered ? 'yes' : '',
                YES_NO,
                value => {
                  run(now => withCardMarks(now, card.id, { numbered: !!value }));
                },
                locked,
              ),
            ],
            [
              'Definition',
              choice(
                card.definition ? 'yes' : '',
                YES_NO,
                value => {
                  run(now => withCardMarks(now, card.id, { definition: !!value }));
                },
                locked,
              ),
            ],
            ...(card.from
              ? ([['Branches from', linearOf(stepOf(sheet, card.from)?.step.formula ?? []) || card.from]] as PropRow[])
              : []),
            ...(card.frame
              ? ([['Frame', sheet.frames.find(one => one.id === card.frame)?.title ?? card.frame]] as PropRow[])
              : []),
          ],
        ],
        [
          'Place',
          [
            [
              'X',
              numbered(
                String(card.x),
                value => {
                  run(now => moved(now, [card.id], (Number(value) || 0) - card.x, 0));
                },
                locked,
                { step: 8 },
              ),
            ],
            [
              'Y',
              numbered(
                String(card.y),
                value => {
                  run(now => moved(now, [card.id], 0, (Number(value) || 0) - card.y));
                },
                locked,
                { step: 8 },
              ),
            ],
          ],
        ],
      ],
    };
  }
  const found = stepOf(sheet, element);
  if (found) {
    const { step, card } = found;
    return {
      icon: 'sigma',
      colour: 'indigo',
      title: linearOf(step.formula) || 'Empty step',
      subtitle: `Step ${found.at + 1} of ${labelsOf(sheet).get(card.id) ?? 'a card'}`,
      groups: [
        [
          'Step',
          [
            [
              'Linear text',
              typed(
                linearOf(step.formula),
                value => {
                  run(now => {
                    return withFormula(now, step.id, formulaFrom(value));
                  });
                },
                locked,
                true,
              ),
            ],
            [
              'Justification',
              typed(
                step.why ?? '',
                value => {
                  run(now => withWhy(now, step.id, value));
                },
                locked,
                true,
              ),
            ],
            ['MathML', step.formula.map(itemXml).join('') || '–'],
          ],
        ],
      ],
    };
  }
  const frame = sheet.frames.find(one => one.id === element);
  if (frame) {
    return {
      icon: 'sigma',
      colour: 'indigo',
      title: frame.title || 'Frame',
      subtitle: `Frame of ${sheet.cards.filter(one => one.frame === frame.id).length} cards`,
      groups: [
        [
          'Frame',
          [
            [
              'Title',
              typed(
                frame.title,
                value => {
                  run(now => withFrame(now, frame.id, { title: value.trim() }));
                },
                locked,
              ),
            ],
            [
              'Collapsed',
              choice(
                frame.collapsed ? 'yes' : '',
                YES_NO,
                value => {
                  run(now => withFrame(now, frame.id, { collapsed: !!value }));
                },
                locked,
              ),
            ],
            [
              'Width',
              numbered(
                String(frame.width),
                value => {
                  run(now => withFrame(now, frame.id, { width: Math.max(80, Number(value) || frame.width) }));
                },
                locked,
                { min: 80, step: 8 },
              ),
            ],
            [
              'Height',
              numbered(
                String(frame.height),
                value => {
                  run(now => withFrame(now, frame.id, { height: Math.max(48, Number(value) || frame.height) }));
                },
                locked,
                { min: 48, step: 8 },
              ),
            ],
          ],
        ],
      ],
    };
  }
  return null;
}

/* the sheet of one item of a formula: what MathML lets be said of how it looks */
function itemSheet(
  sheet: Sheet,
  part: { step: string; path: string; at: number },
  sheets: Sheets<MmlBox>,
): PropSheet | null {
  const found = stepOf(sheet, part.step);
  if (!found) {
    return null;
  }
  const path = pathOfKey(part.path);
  const item = rowAt(found.step.formula, path)?.[part.at];
  if (!item || item.kind === 'raw') {
    return null;
  }
  const { locked } = sheets;
  const set = (name: string) => (value: string) =>
    void changeBy(
      sheets,
      now => {
        const there = stepOf(now, part.step);
        if (!there) {
          throw new Error('The step is no longer there.');
        }
        return withFormula(now, part.step, withAttribute(there.step.formula, path, part.at, name, value.trim()));
      },
      `${part.step}@${part.path}#${part.at}`,
    );
  const value = (name: string): string => item.attributes[name] ?? '';
  const rows: PropRow[] = [
    ['Variant', choice(value('mathvariant'), VARIANTS, set('mathvariant'), locked)],
    ['Colour', typed(value('mathcolor'), set('mathcolor'), locked)],
    ['Background', typed(value('mathbackground'), set('mathbackground'), locked)],
    ['Size', typed(value('mathsize'), set('mathsize'), locked)],
    ['Display style', choice(value('displaystyle'), TRUTH, set('displaystyle'), locked)],
    ['Intent', typed(value('intent'), set('intent'), locked)],
  ];
  const groups: Array<PropGroup | Falsy> = [['Look', rows]];
  if (item.kind === 'token' && item.tag === 'mo') {
    groups.push([
      'Operator',
      [
        ['Form', choice(value('form'), FORMS, set('form'), locked)],
        ['Stretchy', choice(value('stretchy'), TRUTH, set('stretchy'), locked)],
        ['Large', choice(value('largeop'), TRUTH, set('largeop'), locked)],
        ['Moves its limits', choice(value('movablelimits'), TRUTH, set('movablelimits'), locked)],
        ['Space before', typed(value('lspace'), set('lspace'), locked)],
        ['Space after', typed(value('rspace'), set('rspace'), locked)],
      ],
    ]);
  }
  if (item.kind === 'box' && item.shape === 'frac') {
    groups.push(['Fraction', [['Line thickness', typed(value('linethickness'), set('linethickness'), locked)]]]);
  }
  if (item.kind === 'box' && item.shape === 'table') {
    groups.push([
      'Table',
      [
        ['Columns aligned', choice(value('columnalign'), ALIGNS, set('columnalign'), locked)],
        ['Column lines', choice(value('columnlines'), LINES, set('columnlines'), locked)],
        ['Row lines', choice(value('rowlines'), LINES, set('rowlines'), locked)],
        ['Frame', choice(value('frame'), LINES, set('frame'), locked)],
      ],
    ]);
  }
  return {
    icon: 'sigma',
    colour: 'indigo',
    title: itemSaid(item),
    subtitle: `In ${linearOf(found.step.formula)}`,
    groups,
  };
}

/** What the Properties show for several selected at once: how many cards and steps, and putting the cards in a frame. */
export function severalOf(
  doc: DeepReadonly<MmlBox>,
  elements: readonly string[],
  sheets: Sheets<MmlBox>,
): ReadonlyArray<PropGroup | Falsy> {
  const { read } = readOf(doc.text);
  const cards = elements.filter(id => cardOf(read.sheet, id));
  const steps = elements.filter(id => stepOf(read.sheet, id));
  return [
    [
      'Selected',
      [
        ['Cards', String(cards.length)],
        ['Steps', String(steps.length)],
        ...(cards.length && !sheets.locked
          ? ([
              [
                'Frame',
                {
                  action: 'Put in a Frame',
                  icon: 'canvas',
                  run: () => void changeBy(sheets, now => framed(now, cards, 'Frame').sheet),
                },
              ],
              [
                'Delete',
                {
                  action: 'Delete Selected',
                  icon: 'trash',
                  run: () => void changeBy(sheets, now => removed(now, elements), ''),
                },
              ],
            ] as PropRow[])
          : []),
      ],
    ],
  ];
}
