/* What the notebook does: its cells, the caret between them, the clipboard, undo and the properties. */
import type { DrawnNotebook, NotebookShown } from './opened';
import { useNotebookState } from './use-notebook/notebook-state';
import { makeNotebookOperations } from './use-notebook/notebook-operations';
import { makeNotebookActions } from './use-notebook/notebook-actions';
import { makeNotebookKeys } from './use-notebook/notebook-keys';

/** What Notebook shows and what its events do, worked out before it is drawn. */
export function useNotebook(shown: NotebookShown): DrawnNotebook {
  const notebookState = useNotebookState(shown);
  const { doc, read, locked, chosenKeys, pick, column, session, editing, landing, land, up } = notebookState;
  if (!doc || !read) {
    return { stop: 0 as const };
  }
  const notebookOperations = makeNotebookOperations({ read, doc }, shown, notebookState);
  const { notebook, running, leave, enter, type, sourceOf, writeDraft, moveTo, hide } = notebookOperations;
  const notebookActions = makeNotebookActions(notebookOperations, notebookState);
  const { keys, menu, click } = makeNotebookKeys(notebookState, notebookOperations, notebookActions);
  return {
    stop: 1 as const,
    read,
    notebook,
    chosenKeys,
    editing,
    keys,
    column,
    landing,
    land,
    running: session.now,
    runActions: running.actions,
    pickKernel: running.pick,
    menu,
    click,
    enter,
    leave,
    type,
    sourceOf,
    writeDraft,
    moveTo,
    hide,
    locked,
    up,
    unpick: () => {
      if (editing) {
        leave();
      }
      pick('');
    },
  };
}
