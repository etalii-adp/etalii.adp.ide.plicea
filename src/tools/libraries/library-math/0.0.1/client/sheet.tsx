/* The canvas of a sheet of mathematics, as both math designers draw it (etalii.adp spec 121, FR-025 to FR-034): each
   card where it was put, its steps one under the other and aligned on their relation sign (the left side right-aligned
   before it, the sign and the right side left-aligned after it), the justification of a step beside it, the card's
   label at its right; a branch joined by a line to the step it goes on from; frames with their titles around the cards
   in them, a collapsed frame showing its title only. While a step is edited its caret, its selection and the commands
   that complete a \ typed are drawn over it.

   It only draws: what a press does is of sheet/pointing.ts, which is told what was pressed and, on a
   formula, the caret the press puts. */
import { h, type VNode } from 'preact';
import { relationAt } from '../formula';
import type { Row } from '../items-of';
import type { Editing } from '../notation/keys';
import { whyParts, type Card, type Frame, type Step } from '../uses-of';
import type { Command } from '../signs';
import { caretAt } from './caret';
import { el, Formula } from './formula.tsx';
import type { Marks } from './formula';
import { type SheetPlaneProps, useCardFrame, useEditMarks, useSheetPlane } from './sheet';

/* the formula of a step as it shows: aligned on its relation, or across both columns where it has none */
function stepCells(row: Row, marks: Marks): VNode[] {
  const at = relationAt(row);
  if (at < 0 || !row.length) {
    return [el('td', { class: 'mm-whole', colSpan: 2 }, h(Formula, { row, marks }))];
  }
  return [
    el('td', { class: 'mm-lhs' }, at > 0 ? h(Formula, { row, to: at, marks }) : null),
    el('td', { class: 'mm-rhs' }, h(Formula, { row, from: at, marks })),
  ];
}

/* the caret, the selection and the completions of a step being edited, measured once it is laid out */
const EditMarks = ({
  frame,
  state,
  commands,
}: {
  frame: { current: HTMLElement | null };
  state: Editing;
  commands?: readonly Command[] | undefined;
}): VNode => {
  const { boxes, caret, completions } = useEditMarks(frame, state, commands);
  return el('div', { class: 'mm-edit-marks' }, [
    ...boxes.selection.map((box, n) =>
      el('div', {
        key: 's' + n,
        class: 'mm-selection',
        style: `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`,
      }),
    ),
    caret
      ? el('div', { key: 'c', class: 'mm-caret', style: `left:${caret.x}px;top:${caret.y}px;height:${caret.height}px` })
      : null,
    caret && state.command !== undefined
      ? el('div', { key: 'k', class: 'mm-command', style: `left:${caret.x}px;top:${caret.y + caret.height + 4}px` }, [
          el('div', { class: 'mm-typed' }, '\\' + state.command),
          ...completions.map((one, n) =>
            el('div', { key: one.name, class: 'mm-completion' + (n === 0 ? ' first' : '') }, [
              el('span', { class: 'mm-shows' }, one.shows ?? ''),
              el('span', {}, '\\' + one.name),
              el('span', { class: 'mm-title' }, one.title),
            ]),
          ),
        ])
      : null,
  ]);
};

/* one card: its steps aligned on their relation, its label, and the marks of the step being edited */
const CardView = ({ card, props }: { card: Card; props: SheetPlaneProps }): VNode => {
  const frame = useCardFrame();
  const { sheet, labels, origin, selected, editing, classOf, titleOf, press, doubled, follow } = props;
  const label = labels.get(card.id);
  const editingHere = editing && card.steps.some(step => step.id === editing.step) ? editing : undefined;
  const marksOf = (step: Step): Marks => props.marks?.(step) ?? {};
  const own = classOf?.(card.id);
  const title = titleOf?.(card.id);
  return el(
    'div',
    {
      ref: frame,
      class:
        'mm-card' +
        (selected(card.id) ? ' picked' : '') +
        (card.definition ? ' mm-definition' : '') +
        (editingHere ? ' editing' : '') +
        (own ? ' ' + own : ''),
      'data-el': card.id,
      'data-card': card.id,
      style: `left:${card.x - origin.left}px;top:${card.y - origin.top}px`,
      ...(title ? { title } : {}),
      onPointerDown: (event: PointerEvent) => {
        press(card.id, event);
      },
      onDblClick: (event: MouseEvent) => doubled?.(card.id, event),
    },
    [
      el(
        'table',
        { class: 'mm-chain' },
        el(
          'tbody',
          {},
          card.steps.map(step => {
            const row = editingHere?.step === step.id ? editingHere.state.row : step.formula;
            const mine = classOf?.(step.id);
            const said = titleOf?.(step.id);
            return el(
              'tr',
              {
                key: step.id,
                class:
                  'mm-step' +
                  (selected(step.id) ? ' picked' : '') +
                  (editingHere?.step === step.id ? ' editing' : '') +
                  (mine ? ' ' + mine : ''),
                'data-el': step.id,
                'data-step': step.id,
                ...(said ? { title: said } : {}),
                onPointerDown: (event: PointerEvent) => {
                  const target = event.target as Element;
                  if (target.closest('.mm-why a')) {
                    return;
                  }
                  event.stopPropagation();
                  press(step.id, event, target.closest('math') ? caretAt(target, event.clientX) : undefined);
                },
                onDblClick: (event: MouseEvent) => {
                  event.stopPropagation();
                  doubled?.(step.id, event);
                },
              },
              [
                ...stepCells(row, marksOf(step)),
                el(
                  'td',
                  { class: 'mm-why' },
                  step.why
                    ? whyParts(sheet, step.why).map((part, n) =>
                        'card' in part
                          ? el(
                              'a',
                              {
                                key: n,
                                onPointerDown: (event: PointerEvent) => {
                                  event.stopPropagation();
                                  follow?.(part.card);
                                },
                              },
                              part.text,
                            )
                          : part.text,
                      )
                    : null,
                ),
              ],
            );
          }),
        ),
      ),
      label ? el('div', { class: 'mm-label' }, label) : null,
      editingHere ? h(EditMarks, { frame, state: editingHere.state, commands: editingHere.commands }) : null,
    ],
  );
};

const FrameView = ({ frame, props }: { frame: Frame; props: SheetPlaneProps }): VNode =>
  el(
    'div',
    {
      class: 'mm-frame' + (props.selected(frame.id) ? ' picked' : '') + (frame.collapsed ? ' collapsed' : ''),
      'data-el': frame.id,
      style:
        `left:${frame.x - props.origin.left}px;top:${frame.y - props.origin.top}px;` +
        (frame.collapsed ? '' : `width:${frame.width}px;height:${frame.height}px`),
      onPointerDown: (event: PointerEvent) => {
        props.press(frame.id, event);
      },
      onDblClick: (event: MouseEvent) => props.doubled?.(frame.id, event),
    },
    el('div', { class: 'mm-frame-title' }, [frame.collapsed ? '▸ ' : '', frame.title]),
  );

/** The canvas of a sheet: its frames, the lines of its branches, and its cards. */
export const SheetPlane = (props: SheetPlaneProps): VNode => {
  const { plane, lines, shown } = useSheetPlane(props);
  const { sheet } = props;
  return el('div', { class: 'mm-sheet', ref: plane }, [
    ...sheet.frames.map(frame => h(FrameView, { key: frame.id, frame, props })),
    el(
      'svg',
      { class: 'mm-branches' },
      lines.map(line =>
        el('path', {
          key: line.key,
          d: `M${line.x1} ${line.y1}C${line.x1 + 40} ${line.y1} ${line.x2 - 40} ${line.y2} ${line.x2} ${line.y2}`,
        }),
      ),
    ),
    ...shown.map(card => h(CardView, { key: card.id, card, props })),
  ]);
};
