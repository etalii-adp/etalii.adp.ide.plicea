/* Undo and Redo of the page: the menu of the title bar, its keys and the tools ask them here. */
import { hostings } from '../collaborate/hosted';
import { toast } from '../popups';
import { repaintEverything } from './repaint';
import { settle, state } from './state';
import { act, inTurn, project } from './storage';
import { saveTyped } from './tools/code';
import type { Item } from './types';

/* takes the last change back, or does it again; what was selected or open and is gone gives way to what is there. A
   text that was typed in and not saved yet is saved first, so that it is the last change, and it has its turn after
   the edits that are on their way, which are the changes before it. */
/* the collaboration whose steps Undo takes back in a document: of a shared document, but not of the canvas of a shared
   area or group, whose changes are the project's */
const sharedSteps = (item: Item | null) => (item && !item.children ? hostings.of(item) : undefined);
export const undo = (again = false): void => {
  /* while a shared document shows, the host's own steps in it are taken back by its collaboration (spec 102) */
  const sharing = sharedSteps(state.document);
  if (sharing) {
    void sharing.collaboration.hostUndo(again, state.document?.id).then(why => {
      if (why) toast(why);
      repaintEverything();
    });
    return;
  }
  void saveTyped()
    .then(() => inTurn(() => act(again ? project.history.redo() : project.history.undo())))
    .then(done => {
      if (done) {
        settle();
        repaintEverything();
      }
    });
};
/* what Undo and Redo take back and make again: in a shared document the host's own steps there, otherwise the
   project's */
export const undoLabels = (): { undo: string; redo: string } =>
  sharedSteps(state.document)?.collaboration.hostLabels(state.document?.id) ?? {
    undo: project.history.undoLabel,
    redo: project.history.redoLabel,
  };
