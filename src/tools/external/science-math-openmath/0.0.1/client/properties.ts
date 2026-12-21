/* What the Properties say of what is selected on an OpenMath sheet, and change there (etalii.adp spec 122, FR-024 to
   FR-029): of a card its label, whether it is numbered or a definition, its place and its frame; of a step its formula
   as Popcorn (typed there, it is read back into the formula), its relation to the step before, its reason and its
   OpenMath; of a part of a formula (selected while typing) what it means: a symbol with its dictionary, role, arguments
   and description, a variable with a field to rename it in the step, a number, and for any term a field to make it a
   definition of its own; of a frame its title, whether it is collapsed and its size. Every change is one step of Undo. */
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
import type { OmtBox } from '../document';
import { carriedIndex } from '../format/dictionaries';
import { edited, madeDefinition, renamedVariable, stepRow, termOfItems, withMeaning } from '../format/edit';
import { popcornOf, readPopcorn } from '../format/popcorn';
import { stepMeaning } from '../format/sheet';
import {
  CD,
  NAME,
  OM,
  cardOf,
  framed,
  labelsOf,
  meaningOf,
  moved,
  omXml,
  oms,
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
import { notationsNow, partsOfKey, readOf, saidOf } from './shared';

type Falsy = false | null | undefined | '' | 0;

const YES_NO: readonly Choice[] = [
  ['', 'No'],
  ['yes', 'Yes'],
];
/* the relations a step may have to the step before */
export const RELATIONS: readonly Choice[] = [
  ['', 'None (first step)'],
  ['relation1.eq', '= equals'],
  ['relation1.neq', '≠ not equal'],
  ['relation1.lt', '< less than'],
  ['relation1.leq', '≤ at most'],
  ['relation1.gt', '> greater than'],
  ['relation1.geq', '≥ at least'],
  ['relation1.approx', '≈ approximately'],
  ['logic1.implies', '⇒ implies'],
  ['logic1.equivalent', '⇔ is equivalent to'],
];

/** Changes a sheet by an operation, as one step of Undo; what refuses it is said in the Problems. */
export function changeBy(
  sheets: Pick<Sheets<OmtBox>, 'host' | 'item' | 'change'>,
  operation: (sheet: Sheet) => Sheet,
  pick?: string,
): Promise<void> {
  return sheets
    .change(box => {
      box.text = edited(box.text, sheet => ({ sheet: operation(sheet) }), notationsNow()).text;
    }, pick)
    .catch((error: unknown) => {
      sheets.host.problems.failed(sheets.item, saidOf(error));
    });
}

/* a formula of Popcorn typed in a field, or what is wrong with it */
function popcornTyped(value: string) {
  const read = readPopcorn(value);
  if (read.fault) {
    throw new Error(
      `This is no Popcorn: ${read.fault.message}${read.fault.column ? ` (column ${read.fault.column})` : ''}`,
    );
  }
  return read.om;
}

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

/* what an item of a formula means, in words */
function itemSaid(item: Item): string {
  if (item.kind !== 'token') {
    return 'Term';
  }
  if (item.attributes[CD] && item.attributes[NAME]) {
    return `Symbol ${item.attributes[CD]}.${item.attributes[NAME]}`;
  }
  if (item.attributes[OM] === 'v' || item.tag === 'mi') {
    return `Variable ${item.text}`;
  }
  if (item.tag === 'mn') {
    return `Number ${item.text}`;
  }
  return `Sign ${item.text}`;
}

/* the sheet of one part of a formula: what it means, and the changes of meaning that can be made from it */
function itemSheet(
  sheet: Sheet,
  part: { step: string; path: string; at: number },
  sheets: Sheets<OmtBox>,
): PropSheet | null {
  const found = stepOf(sheet, part.step);
  if (!found) {
    return null;
  }
  const notations = notationsNow();
  const item = rowAt(found.step.formula, pathOfKey(part.path))?.[part.at];
  if (!item || item.kind === 'raw') {
    return null;
  }
  const { locked } = sheets;
  const groups: Array<PropGroup | Falsy> = [];
  const cd = item.kind === 'token' ? item.attributes[CD] : undefined;
  const name = item.kind === 'token' ? item.attributes[NAME] : undefined;
  const symbol = cd && name ? carriedIndex().symbol(cd, name) : undefined;
  if (symbol) {
    const arity = symbol.arity
      ? symbol.arity.max === undefined
        ? `${symbol.arity.min} or more`
        : symbol.arity.min === symbol.arity.max
          ? String(symbol.arity.min)
          : `${symbol.arity.min} to ${symbol.arity.max}`
      : '';
    groups.push([
      'Symbol',
      [
        ['Dictionary', symbol.cd],
        ['Name', symbol.name],
        ['Role', symbol.role],
        ...(arity ? ([['Arguments', arity]] as PropRow[]) : []),
        ['Meaning', symbol.description.replace(/\s+/g, ' ').trim()],
      ],
    ]);
  } else if (item.kind === 'token' && (item.attributes[OM] === 'v' || (item.tag === 'mi' && !cd))) {
    groups.push([
      'Variable',
      [
        [
          'Rename in step',
          typed(
            item.text,
            value =>
              void changeBy(
                sheets,
                now => renamedVariable(now, part.step, item.text, value.trim(), notations),
                part.step,
              ),
            locked,
          ),
        ],
      ],
    ]);
  }
  const path = termOfItems(found.step, [item], notations);
  const meaning = meaningOf([item], notations).om;
  groups.push([
    'Term',
    [
      ['Popcorn', popcornOf(meaning) ?? '–'],
      ...(path && path.length
        ? ([
            [
              'Define as',
              typed(
                '',
                value => {
                  const named = value.trim();
                  if (named) {
                    void changeBy(
                      sheets,
                      now => madeDefinition(now, part.step, path.join('.'), named, notations).sheet,
                      part.step,
                    );
                  }
                },
                locked,
              ),
            ],
          ] as PropRow[])
        : []),
    ],
  ]);
  return {
    icon: 'sigma',
    colour: 'indigo',
    title: itemSaid(item),
    subtitle: `In ${popcornOf(stepMeaning(found.step, notations).om) ?? 'a step'}`,
    groups,
  };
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
