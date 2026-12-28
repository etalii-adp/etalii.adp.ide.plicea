/* What the canvas of a sheet works out: how much of the plane its cards and frames take and, once it is laid out, the marks
   of the step being edited, the lines of its branches and the sizes of its cards. */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { selectedRange, type Caret, type Editing } from '../notation/keys';
import type { Card, Sheet, Step } from '../uses-of';
import { completionsOf, COMMANDS } from '../notation/symbols';
import type { Command } from '../signs';
import { caretBox, selectionBoxes, type Box } from './caret';
import type { Marks } from './formula';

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

/* the caret, the selection and the completions of a step being edited, measured once it is laid out */
export function useEditMarks(
  frame: { current: HTMLElement | null },
  state: Editing,
  commands: readonly Command[] | undefined,
): { boxes: { selection: Box[] }; caret: Box | undefined; completions: readonly Command[] } {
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
  return { boxes, caret, completions };
}

/* the element of a card, which the marks of a step in it are measured in */
export const useCardFrame = (): RefObject<HTMLDivElement | null> => useRef<HTMLDivElement>(null);

/** The cards of a sheet that show, and the lines of its branches between them once they are laid out. */
export function useSheetPlane(props: SheetPlaneProps): {
  plane: RefObject<HTMLDivElement | null>;
  lines: readonly Line[];
  shown: readonly Card[];
} {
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
  return { plane, lines, shown };
}
