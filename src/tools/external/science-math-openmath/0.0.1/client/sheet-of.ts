/* The properties of what is chosen on an OpenMath sheet: a card, a step or a symbol. */
import {
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../core/client/common/tool/kit';
import type { OmtBox } from '../document';
import { notationsNow, partsOfKey, readOf } from './shared';
import {
  type Sheet,
  cardOf,
  framed,
  labelsOf,
  moved,
  omXml,
  oms,
  removed,
  stepOf,
  withCardMarks,
  withFormula,
  withFrame,
  withWhy,
} from '../../../../libraries/library-math/0.0.1/public';
import { type Falsy, RELATIONS, YES_NO, changeBy, itemSheet, popcornTyped } from './properties';
import { popcornOf } from '../format/popcorn-of';
import { stepMeaning } from '../format/sheet';
import { stepRow, withMeaning } from '../format/edit';

/** The sheet of a card, a step, a frame or a part of a formula, by its key; none for anything else. */
export function sheetOf(doc: DeepReadonly<OmtBox>, element: string, sheets: Sheets<OmtBox>): PropSheet | null {
  const { read } = readOf(doc.text);
  const sheet = read.sheet;
  const notations = notationsNow();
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
              ? ([
                  [
                    'Branches from',
                    popcornOf(stepMeaning(stepOf(sheet, card.from)?.step ?? { id: '', formula: [] }, notations).om) ??
                      card.from,
                  ],
                ] as PropRow[])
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
    const meaning = stepMeaning(step, notations);
    const relation = meaning.relation ? `${meaning.relation.cd}.${meaning.relation.name}` : '';
    const relations = RELATIONS.some(([value]) => value === relation)
      ? RELATIONS
      : [...RELATIONS, [relation, relation] as const];
    return {
      icon: 'sigma',
      colour: 'indigo',
      title: popcornOf(meaning.om) ?? 'Step',
      subtitle: `Step ${found.at + 1} of ${labelsOf(sheet).get(card.id) ?? 'a card'}`,
      groups: [
        [
          'Step',
          [
            [
              'Popcorn',
              typed(
                popcornOf(meaning.om) ?? '',
                value => {
                  run(now => withMeaning(now, step.id, () => popcornTyped(value), notations));
                },
                locked,
                true,
              ),
            ],
            [
              'Relation',
              choice(
                relation,
                relations,
                value => {
                  const [cd, name] = value.split('.');
                  run(now =>
                    withFormula(now, step.id, stepRow(meaning.om, cd && name ? oms(cd, name) : undefined, notations)),
                  );
                },
                locked,
              ),
            ],
            [
              'Why',
              typed(
                step.why ?? '',
                value => {
                  run(now => withWhy(now, step.id, value));
                },
                locked,
                true,
              ),
            ],
            ['OpenMath', omXml(meaning.om)],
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

/** What the Properties show for several selected at once: how many cards and steps, and putting the cards in a frame. */
export function severalOf(
  doc: DeepReadonly<OmtBox>,
  elements: readonly string[],
  sheets: Sheets<OmtBox>,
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
