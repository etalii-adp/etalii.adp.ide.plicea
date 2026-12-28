/* The keys while a formula of a sheet is typed in. Each part answers whether it took the press; the first that did ends
   it. */
import type { Drawing, Typing } from './form';
import { saidOf } from './names';
import { setTypingNow } from './changing';
import { end, leave, newStep, update } from './typing';
import { type Answer, type Key, caretRow, editingOf, inserted, selectedRange } from '../../notation/keys';
import { typed } from '../../notation/keys/typed';
import { pressed } from '../../notation/keys/pressed';
import { stepOf } from '../../public';
import { perhaps } from '../../../../../../core/platform/present';

const holdsControl = (event: KeyboardEvent): boolean => event.ctrlKey || event.metaKey;

/* a key press as the keys of a formula read it */
const keyOf = (event: KeyboardEvent): Key => ({
  key: event.key,
  ...(event.shiftKey ? { shift: true } : {}),
  ...(holdsControl(event) ? { control: true } : {}),
  ...(event.altKey ? { alt: true } : {}),
});

/* Enter: the next step, starting with the relation; Shift+Enter: a branch; Ctrl+Enter: a new card below */
function entered(drawing: Drawing, now: Typing, event: KeyboardEvent): boolean {
  if (event.key !== 'Enter' || event.altKey || now.state.command !== undefined) {
    return false;
  }
  const beside = event.shiftKey ? 'branch' : 'step';
  newStep(drawing, holdsControl(event) ? 'card' : beside);
  return true;
}

/* Undo and Redo: what was typed and not yet written is taken back first; else typing stops, and the page does it */
function undone(drawing: Drawing, now: Typing): boolean {
  if (!now.dirty) {
    end(drawing);
    return false;
  }
  const there = stepOf(drawing.sheet, now.step);
  setTypingNow(drawing, { ...now, state: editingOf(there?.step.formula ?? []), dirty: false });
  clearTimeout(drawing.rest.current);
  return true;
}

/* copies what is selected of the formula, or all of it, and takes what is selected away where it is cut */
function copied(drawing: Drawing, now: Typing, cut: boolean): void {
  const range = selectedRange(now.state);
  const items = range ? caretRow(now.state).slice(range[0], range[1]) : now.state.row;
  void perhaps(navigator.clipboard)?.writeText(drawing.form.textOf(items));
  const answer = cut && range ? pressed(now.state, { key: 'Backspace' }) : undefined;
  if (answer) {
    update(drawing, answer.state);
  }
}

/* puts the formula a text makes in at the caret */
function pasted(drawing: Drawing, text: string): void {
  const { form, shown, typingNow } = drawing;
  try {
    const now = typingNow.current;
    if (now) {
      update(drawing, inserted(now.state, form.itemsOf(text)));
    }
  } catch (error) {
    shown.host.problems.failed(shown.item, saidOf(error));
  }
}
function paste(drawing: Drawing): void {
  const { host, item } = drawing.shown;
  void perhaps(navigator.clipboard)
    ?.readText()
    .then(
      text => {
        pasted(drawing, text);
      },
      () => {
        host.problems.failed(item, 'The clipboard could not be read.');
      },
    );
}

/* the keys with Ctrl or Cmd held; undefined where it is none of these, which the formula may know */
function withControl(drawing: Drawing, now: Typing, key: string): boolean | undefined {
  switch (key) {
    case 'z':
    case 'Z':
    case 'y':
      return undone(drawing, now);
    case 'c':
    case 'x':
      copied(drawing, now, key === 'x');
      return true;
    case 'v':
      paste(drawing);
      return true;
    default:
      return undefined;
  }
}

/** Whether a press is one character, typed with neither Ctrl nor Alt. */
export const isCharacter = (event: KeyboardEvent): boolean =>
  !holdsControl(event) && !event.altKey && event.key.length === 1;

/** A key pressed while a formula is typed in; answers whether it took the press. */
export function typingKey(drawing: Drawing, now: Typing, event: KeyboardEvent): boolean {
  if (entered(drawing, now, event)) {
    return true;
  }
  const taken = holdsControl(event) ? withControl(drawing, now, event.key) : undefined;
  if (taken !== undefined) {
    return taken;
  }
  const commands = drawing.form.commands();
  const answer: Answer | undefined = isCharacter(event)
    ? typed(now.state, event.key, commands)
    : pressed(now.state, keyOf(event), commands);
  if (!answer) {
    return false;
  }
  if (answer.state !== now.state) {
    update(drawing, answer.state);
  }
  if (answer.out) {
    leave(drawing, answer.out);
  }
  return true;
}
