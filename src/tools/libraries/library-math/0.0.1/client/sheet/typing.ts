/* Typing in a formula of a sheet: where it starts and ends, when what was typed is written into the file, and the steps
   that are added while typing. */
import type { Drawing } from './form';
import { making, run, setTypingNow, typeInNew } from './changing';
import { type Caret, type Editing, type Out, editingOf } from '../../notation/keys';
import { type Sheet, addBranch, addCard, addStep, stepOf, withFormula } from '../../public';
import { present } from '../../../../../../core/platform/present';

/* how long a formula rests before what was typed is written, as one step of Undo */
const REST = 700;

/** Writes what was typed in a formula into the file, as one step of Undo. */
export function commit(drawing: Drawing): Promise<void> {
  const { rest, typingNow, setTyping } = drawing;
  clearTimeout(rest.current);
  const now = typingNow.current;
  if (!now?.dirty) {
    return Promise.resolve();
  }
  typingNow.current = { ...now, dirty: false };
  setTyping(current => (current?.step === now.step ? { ...current, dirty: false } : current));
  return run(
    drawing,
    sheet => (stepOf(sheet, now.step) ? withFormula(sheet, now.step, now.state.row) : sheet),
    now.step,
  );
}

/** Takes the formula typed in as it became: drawn at once, written once it rests. */
export function update(drawing: Drawing, state: Editing): void {
  const { rest, typingNow } = drawing;
  const now = typingNow.current;
  if (!now) {
    return;
  }
  const dirty = now.dirty || state.row !== now.state.row;
  setTypingNow(drawing, { step: now.step, state, dirty });
  clearTimeout(rest.current);
  if (dirty) {
    rest.current = setTimeout(() => void commit(drawing), REST);
  }
}

/** Starts typing in a step, at a caret or at its end; a step that cannot be typed in is selected. */
export function begin(drawing: Drawing, step: string, caret?: Caret): void {
  const { sheet, shown, typingNow, writable } = drawing;
  const found = stepOf(sheet, step);
  if (!found || !writable) {
    shown.pick(step);
    return;
  }
  const now = typingNow.current;
  const same = now?.step === step ? now : undefined;
  if (now && !same) {
    void commit(drawing);
  }
  const state = editingOf(same ? same.state.row : found.step.formula, caret);
  setTypingNow(drawing, { step, state, dirty: !!same?.dirty });
  if (shown.picked !== step) {
    shown.pick(step);
  }
}

/** Stops typing; what was typed is written. */
export function end(drawing: Drawing): void {
  void commit(drawing);
  setTypingNow(drawing, null);
}

/** Goes on in the step before or after the one typed in, or stops where there is none. */
function goBeside(drawing: Drawing, step: string, by: 1 | -1): void {
  const found = stepOf(drawing.sheet, step);
  const to = found?.card.steps[found.at + by]?.id;
  if (!to) {
    end(drawing);
    return;
  }
  begin(drawing, to, by === 1 ? { path: [], at: 0 } : undefined);
}

/** Goes where the caret went as it left the formula. */
export function leave(drawing: Drawing, out: Out): void {
  const now = drawing.typingNow.current;
  if (!now) {
    return;
  }
  if (out === 'done') {
    end(drawing);
    drawing.shown.pick(now.step);
    return;
  }
  void commit(drawing);
  goBeside(drawing, now.step, out === 'next' || out === 'down' ? 1 : -1);
}

/** What is added while typing: the next step, starting with the relation; a branch; or a new card below. */
export type Added = 'step' | 'branch' | 'card';

/* a sheet with a step, a branch or a card added after a step, and the new step */
function added(
  sheet: Sheet,
  step: string,
  how: Added,
  sizes: Drawing['sizes'],
): { sheet: Sheet; step: string | undefined } {
  if (how === 'step') {
    return addStep(sheet, { step });
  }
  const { card } = present(stepOf(sheet, step), 'the step that is typed in');
  const size = sizes.current.get(card.id);
  if (how === 'branch') {
    return addBranch(sheet, step, size?.width ?? 320);
  }
  const below = card.y + (size?.height ?? 56 * card.steps.length) + 32;
  const made = addCard(sheet, { x: card.x, y: below });
  return { sheet: made.sheet, step: made.steps[0] };
}

/** Adds a step, a branch or a card after the step typed in, and goes on typing there. */
export function newStep(drawing: Drawing, how: Added): void {
  const { rest, sizes, typingNow } = drawing;
  const now = typingNow.current;
  if (!now) {
    return;
  }
  const { step, state } = now;
  void making(
    drawing,
    sheet => added(stepOf(sheet, step) ? withFormula(sheet, step, state.row) : sheet, step, how, sizes),
    made => {
      typeInNew(drawing, made);
    },
    step,
  );
  typingNow.current = { ...now, dirty: false };
  clearTimeout(rest.current);
}
