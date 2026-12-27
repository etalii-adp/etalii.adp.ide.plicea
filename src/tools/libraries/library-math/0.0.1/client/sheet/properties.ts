/* What the Properties say of what is selected on a sheet, and change there: of a card its label, whether it is numbered or
   a definition, its place and its frame; of a frame its title, whether it is collapsed and its size; of several the
   ways to frame and delete them. What they say of a step and of an item of its formula is the form's. Every change is
   one step of Undo. */
import type { Operation, SheetForm, TextBox } from './form';
import { changeBy } from './changing';
import { partsOfKey } from './names';
import {
  type Card,
  type Frame,
  type Sheet,
  type Step,
  cardOf,
  framed,
  labelsOf,
  moved,
  removed,
  stepOf,
  withCardMarks,
  withFrame,
} from '../../public';
import {
  type Choice,
  type DeepReadonly,
  type PropGroup,
  type PropRow,
  type PropSheet,
  type Sheets,
  choice,
  numbered,
  typed,
} from '../../../../../../core/client/common/tool/kit';

const YES_NO: readonly Choice[] = [
  ['', 'No'],
  ['yes', 'Yes'],
];

/* what a sheet of properties works with */
interface Selected {
  readonly form: SheetForm;
  readonly sheet: Sheet;
  readonly run: (operation: Operation) => void;
  readonly locked: boolean;
}

const yesNo = (is: boolean | undefined, set: (to: boolean) => void, locked: boolean): PropRow[1] =>
  choice(
    is ? 'yes' : '',
    YES_NO,
    value => {
      set(!!value);
    },
    locked,
  );

function cardSheet({ form, sheet, run, locked }: Selected, card: Card): PropSheet {
  const marks = (to: Parameters<typeof withCardMarks>[2]): void => {
    run(now => withCardMarks(now, card.id, to));
  };
  const rows: PropRow[] = [
    [
      'Label',
      typed(
        card.label ?? '',
        value => {
          marks({ label: value.trim() || null });
        },
        locked,
      ),
    ],
    [
      'Numbered',
      yesNo(
        card.numbered,
        numbered => {
          marks({ numbered });
        },
        locked,
      ),
    ],
    [
      'Definition',
      yesNo(
        card.definition,
        definition => {
          marks({ definition });
        },
        locked,
      ),
    ],
  ];
  if (card.from) {
    const from = stepOf(sheet, card.from)?.step ?? { id: '', formula: [] };
    rows.push(['Branches from', form.properties.textOf(from) ?? card.from]);
  }
  if (card.frame) {
    rows.push(['Frame', sheet.frames.find(one => one.id === card.frame)?.title ?? card.frame]);
  }
  const place = (at: number, by: (far: number) => [number, number]): PropRow[1] =>
    numbered(
      String(at),
      value => {
        run(now => moved(now, [card.id], ...by((Number(value) || 0) - at)));
      },
      locked,
      { step: 8 },
    );
  return {
    icon: 'sigma',
    colour: 'indigo',
    title: labelsOf(sheet).get(card.id) ?? 'Card',
    subtitle: `${card.steps.length} step${card.steps.length === 1 ? '' : 's'}`,
    groups: [
      ['Card', rows],
      [
        'Place',
        [
          ['X', place(card.x, far => [far, 0])],
          ['Y', place(card.y, far => [0, far])],
        ],
      ],
    ],
  };
}

function stepSheet({ form, sheet, run, locked }: Selected, step: Step, card: Card, at: number): PropSheet {
  const { rows, textOf, untitled } = form.properties;
  return {
    icon: 'sigma',
    colour: 'indigo',
    title: textOf(step) ?? untitled,
    subtitle: `Step ${at + 1} of ${labelsOf(sheet).get(card.id) ?? 'a card'}`,
    groups: [['Step', rows(step, run, locked)]],
  };
}

function frameSheet({ sheet, run, locked }: Selected, frame: Frame): PropSheet {
  const change = (to: Parameters<typeof withFrame>[2]): void => {
    run(now => withFrame(now, frame.id, to));
  };
  /* a side of the frame, which stays as it is where no number is typed */
  const side = (name: 'width' | 'height', min: number): PropRow[1] =>
    numbered(
      String(frame[name]),
      value => {
        change({ [name]: Math.max(min, Number(value) || frame[name]) });
      },
      locked,
      { min, step: 8 },
    );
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
                change({ title: value.trim() });
              },
              locked,
            ),
          ],
          [
            'Collapsed',
            yesNo(
              frame.collapsed,
              collapsed => {
                change({ collapsed });
              },
              locked,
            ),
          ],
          ['Width', side('width', 80)],
          ['Height', side('height', 48)],
        ],
      ],
    ],
  };
}

/** The sheet of a card, a step, a frame or an item of a formula, by its key; none for anything else. */
export function sheetOf(
  form: SheetForm,
  doc: DeepReadonly<TextBox>,
  element: string,
  sheets: Sheets<TextBox>,
): PropSheet | null {
  const { sheet } = form.read(doc.text);
  const part = partsOfKey(element);
  if (part) {
    return form.properties.itemSheet(sheet, part, sheets);
  }
  const selected: Selected = {
    form,
    sheet,
    run: operation => void changeBy(form, sheets, operation, element),
    locked: !!sheets.locked,
  };
  const card = cardOf(sheet, element);
  if (card) {
    return cardSheet(selected, card);
  }
  const found = stepOf(sheet, element);
  if (found) {
    return stepSheet(selected, found.step, found.card, found.at);
  }
  const frame = sheet.frames.find(one => one.id === element);
  return frame ? frameSheet(selected, frame) : null;
}

/** What the Properties show for several selected at once: how many cards and steps, and putting the cards in a frame. */
export function severalOf(
  form: SheetForm,
  doc: DeepReadonly<TextBox>,
  elements: readonly string[],
  sheets: Sheets<TextBox>,
): readonly PropGroup[] {
  const { sheet } = form.read(doc.text);
  const cards = elements.filter(id => cardOf(sheet, id));
  const steps = elements.filter(id => stepOf(sheet, id));
  const rows: PropRow[] = [
    ['Cards', String(cards.length)],
    ['Steps', String(steps.length)],
  ];
  if (cards.length && !sheets.locked) {
    rows.push(
      [
        'Frame',
        {
          action: 'Put in a Frame',
          icon: 'canvas',
          run: () => void changeBy(form, sheets, now => framed(now, cards, 'Frame').sheet),
        },
      ],
      [
        'Delete',
        {
          action: 'Delete Selected',
          icon: 'trash',
          run: () => void changeBy(form, sheets, now => removed(now, elements), ''),
        },
      ],
    );
  }
  return [['Selected', rows]];
}
