/* Undo and Redo of the page: the menu of the title bar, its keys and the tools ask them here. */
import { failed } from './failed';
import { settle, state, toolChanged } from './state';
import { act, inTurn, openedProject } from './storage';
import { saveTyped } from './tools/code';
import { sharing } from './sharing';

/* the changes of the tools that are on their way and not written yet (ToolHost.hierarchy.onItsWay) */
const onTheirWay = new Set<Promise<unknown>>();
export const onItsWay = (change: Promise<unknown>): void => {
  const settled = change.then(
    () => undefined,
    () => undefined,
  );
  onTheirWay.add(settled);
  void settled.then(() => onTheirWay.delete(settled));
};

/* takes the last change back, or does it again; what was selected or open and is gone gives way to what is there. A
   text that was typed in and not saved yet is saved first, so that it is the last change, and it has its turn after
   the edits that are on their way, which are the changes before it. */
export const undo = (again = false): void => {
  /* while a shared document shows, the host's own steps in it are taken back by its collaboration (spec 102) */
  const shared = state.document && sharing().undo(state.document, again);
  if (shared) {
    void shared.then(why => {
      if (why) {
        failed(why, undefined, state.document);
      }
      toolChanged({ view: true, sheet: true });
    });
    return;
  }
  void Promise.all([saveTyped(), ...onTheirWay])
    .then(() => inTurn(() => act(again ? openedProject().history.redo() : openedProject().history.undo())))
    .then(done => {
      if (done) {
        settle();
      }
    });
};
/* what Undo and Redo take back and make again: in a shared document the host's own steps there, otherwise the
   project's */
export const undoLabels = (): { undo: string; redo: string } =>
  (state.document && sharing().labels(state.document)) ?? {
    undo: openedProject().history.undoLabel,
    redo: openedProject().history.redoLabel,
  };
