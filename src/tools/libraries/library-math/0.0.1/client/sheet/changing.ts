/* Changing the sheet that is drawn, each change one step of Undo. */
import type { Drawing, Operation, SheetChange, SheetForm, Typing } from './form';
import { saidOf } from './names';
import { editingOf } from '../../notation/keys';

/** Changes the sheet of a file by an operation, as one step of Undo; what refuses it is said in the Problems. */
export const changeBy = (
  { edited }: Pick<SheetForm, 'edited'>,
  { change, host, item }: SheetChange,
  operation: Operation,
  pick?: string,
): Promise<void> =>
  change(box => {
    box.text = edited(box.text, operation);
  }, pick).catch((error: unknown) => {
    host.problems.failed(item, saidOf(error));
  });

/** Changes the sheet by an operation; what it is given, or what was selected, is selected after it. */
export const run = ({ form, shown }: Drawing, operation: Operation, keep?: string): Promise<void> =>
  shown.locked ? Promise.resolve() : changeBy(form, shown, operation, keep ?? shown.picked);

/** Changes the sheet by an operation that makes a step, and does something with that step once it is there. */
export async function making(
  drawing: Drawing,
  operation: (sheet: Parameters<Operation>[0]) => { sheet: ReturnType<Operation>; step: string | undefined },
  then: (step: string) => void,
  keep?: string,
): Promise<void> {
  let made: string | undefined;
  await run(
    drawing,
    sheet => {
      const added = operation(sheet);
      made = added.step;
      return added.sheet;
    },
    keep,
  );
  if (made) {
    then(made);
  }
}

/** Says what is typed in now, at once for the keys and with the next draw for the page. */
export function setTypingNow({ typingNow, setTyping }: Drawing, now: Typing | null): void {
  typingNow.current = now;
  setTyping(now);
}

/** Starts typing in a step that was just made and is still empty. */
export function typeInNew(drawing: Drawing, step: string): void {
  setTypingNow(drawing, { step, state: editingOf([]), dirty: false });
  drawing.shown.pick(step);
}
