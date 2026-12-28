/* The canvas of a sheet of mathematics, as both math designers draw it (etalii.adp spec 121, FR-025 to FR-034): each
   card where it was put, its steps one under the other and aligned on their relation sign (the left side right-aligned
   before it, the sign and the right side left-aligned after it), the justification of a step beside it, the card's
   label at its right; a branch joined by a line to the step it goes on from; frames with their titles around the cards
   in them, a collapsed frame showing its title only. While a step is edited its caret, its selection and the commands
   that complete a \ typed are drawn over it.

   It only draws: what a press does is of sheet/pointing.ts, which is told what was pressed and, on a
   formula, the caret the press puts. */
import { h, type VNode } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { relationAt } from '../formula';
import type { Row } from '../items-of';
import { selectedRange, type Caret, type Editing } from '../keys';
import { whyParts, type Card, type Frame, type Sheet, type Step } from '../uses-of';
import { completionsOf, COMMANDS } from '../symbols';
import type { Command } from '../signs';
import { caretAt, caretBox, selectionBoxes, type Box } from './caret';
import { el, Formula, type Marks } from './formula.tsx';

export interface Origin {
  readonly left: number;
  readonly top: number;
}
/* what the canvas is drawn with */
export interface SheetPlaneProps {
  readonly sheet: Sheet;
  readonly labels: ReadonlyMap<string, string>;
  /* the point of the sheet at the top left corner of the plane */
  readonly origin: Origin;
  readonly selected: (id: string) => boolean;
  /* the step being edited, with its state */
  readonly editing?: { readonly step: string; readonly state: Editing; readonly commands?: readonly Command[] };
  /* what is marked in a step: its open folds, its definitions, uses and problems */
  readonly marks?: (step: Step) => Marks;
  /* a class for a card or a step: a problem, a definition */
  readonly classOf?: (id: string) => string | undefined;
  /* the words of a problem of a card or a step, shown when the pointer rests on it */
  readonly titleOf?: (id: string) => string | undefined;
  /* a press on a card, a step (with the caret it puts) or a frame */
  readonly press: (id: string, event: PointerEvent, caret?: Caret) => void;
  readonly doubled?: (id: string, event: MouseEvent) => void;
  /* a label in a justification, clicked: the card it names */
  readonly follow?: (card: string) => void;
  /* the sizes of the cards as drawn, told whenever they change */
  readonly measured?: (sizes: ReadonlyMap<string, { width: number; height: number }>) => void;
}

/* a line from the step a branch goes on from to the branch's card */
interface Line {
  readonly key: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** The plane's frame: where it starts and how large it is, from the cards and frames on it and their sizes. */
export function extentOf(
  sheet: Sheet,
  sizes: ReadonlyMap<string, { width: number; height: number }> = new Map(),
): Origin & { width: number; height: number } {
  const boxes = [
    ...sheet.cards.map(card => ({
      x: card.x,
      y: card.y,
      ...(sizes.get(card.id) ?? { width: 240, height: 48 * card.steps.length }),
    })),
    ...sheet.frames,
  ];
  if (!boxes.length) {
    return { left: 0, top: 0, width: 900, height: 600 };
  }
  const left = Math.min(...boxes.map(one => one.x)) - 40;
  const top = Math.min(...boxes.map(one => one.y)) - 40;
  const right = Math.max(...boxes.map(one => one.x + one.width)) + 60;
  const bottom = Math.max(...boxes.map(one => one.y + one.height)) + 40;
  return { left, top, width: Math.max(400, right - left), height: Math.max(240, bottom - top) };
}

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
  const [boxes, setBoxes] = useState<{ caret?: Box | undefined; selection: Box[] }>({ selection: [] });
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) {
      return;
    }
    const range = selectedRange(state);
    const next = {
      caret: caretBox(element, state.caret),
      selection: range ? selectionBoxes(element, state.caret.path, range[0], range[1]) : [],
    };
    if (JSON.stringify(next) !== JSON.stringify(boxes)) {
      setBoxes(next);
    }
  });
  const caret = boxes.caret;
  const completions = state.command !== undefined ? completionsOf(state.command, commands ?? COMMANDS).slice(0, 8) : [];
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
  const frame = useRef<HTMLDivElement>(null);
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
  const plane = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<readonly Line[]>([]);
  const sizes = useRef(new Map<string, { width: number; height: number }>());
  const { sheet } = props;
  const collapsed = new Set(sheet.frames.filter(frame => frame.collapsed).map(frame => frame.id));
  const shown = sheet.cards.filter(card => !card.frame || !collapsed.has(card.frame));
  /* once laid out: the lines of the branches between what was drawn, and the sizes of the cards */
  useLayoutEffect(() => {
    const element = plane.current;
    if (!element) {
      return;
    }
    const zoom = Number(element.closest<HTMLElement>('[data-zoom]')?.dataset.zoom) || 1;
    const outer = element.getBoundingClientRect();
    const boxOf = (selector: string): Box | undefined => {
      const found = element.querySelector(selector);
      if (!found) {
        return undefined;
      }
      const rect = found.getBoundingClientRect();
      return {
        x: (rect.left - outer.left) / zoom,
        y: (rect.top - outer.top) / zoom,
        width: rect.width / zoom,
        height: rect.height / zoom,
      };
    };
    const next: Line[] = [];
    const measured = new Map<string, { width: number; height: number }>();
    for (const card of shown) {
      const box = boxOf(`[data-card="${card.id}"]`);
      if (box) {
        measured.set(card.id, { width: Math.round(box.width), height: Math.round(box.height) });
      }
      if (!card.from || !box) {
        continue;
      }
      const from = boxOf(`[data-step="${card.from}"]`);
      if (!from) {
        continue;
      }
      next.push({
        key: card.id,
        x1: from.x + from.width,
        y1: from.y + from.height / 2,
        x2: box.x,
        y2: box.y + Math.min(box.height / 2, 22),
      });
    }
    if (JSON.stringify(next) !== JSON.stringify(lines)) {
      setLines(next);
    }
    const before = sizes.current;
    const changed =
      measured.size !== before.size ||
      [...measured].some(
        ([id, size]) => before.get(id)?.width !== size.width || before.get(id)?.height !== size.height,
      );
    if (changed) {
      sizes.current = measured;
      props.measured?.(measured);
    }
  });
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
