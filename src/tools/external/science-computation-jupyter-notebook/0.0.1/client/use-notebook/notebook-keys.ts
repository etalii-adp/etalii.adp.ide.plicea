/* The keys of a notebook, the menu of a cell and pressing on one. */
import {
  KEYS,
  type KeyScope,
  type MenuEntry,
  pickedOf,
  pressed,
  twice,
} from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';
import type { Cell } from '../../format/model';
import { cellKey } from '../shared';
import type { NotebookState } from './notebook-state';
import type { NotebookOperationsParts } from './notebook-operations';
import type { NotebookActionsParts } from './notebook-actions';

/** What the other parts of the page take from here. */
export interface NotebookKeysParts {
  readonly keys: KeyScope;
  readonly menu: (event: MouseEvent, cell?: Cell) => void;
  readonly click: (event: MouseEvent, cell: Cell) => void;
}

/** The keys of a notebook, the menu of a cell and pressing on one. */
export function makeNotebookKeys(
  { editing, chord, locked, chosenKeys, pick, host }: NotebookState,
  { chosen, running, leave, split, remove, step, enter, notebook }: NotebookOperationsParts,
  { cellActions, notebookActions }: NotebookActionsParts,
): NotebookKeysParts {
  /* the keys (keys.ts): the lines of the menu of what is chosen, and besides them walking the cells, entering and
     leaving one, the pair D D, and splitting the cell typed in at its caret */
  const keys: KeyScope = {
    fields: true,
    commands: () => (editing ? [] : chosen.length ? cellActions() : notebookActions()),
    keys: event => {
      const typing = event.target instanceof HTMLTextAreaElement;
      if (typing) {
        if (running.typedKeys(event)) {
          return true;
        }
        if (pressed(event, KEYS.leaveCell)) {
          leave();
          return true;
        }
        if (pressed(event, KEYS.splitCell) && editing) {
          const area = event.target;
          const line = area.value.slice(0, area.selectionStart).split('\n').length;
          if (line > 1) {
            split(editing, line);
          }
          return true;
        }
        return false;
      }
      if (running.chosenKeys(event, chord.current)) {
        return true;
      }
      if (twice(event, KEYS.deleteCells, chord.current)) {
        if (!locked) {
          remove();
        }
        return true;
      }
      if (chosen.length && pressed(event, KEYS.remove)) {
        if (!locked) {
          remove();
        }
        return true;
      }
      if (pressed(event, KEYS.stepUp) || pressed(event, KEYS.previousCell)) {
        step(-1);
        return true;
      }
      if (pressed(event, KEYS.stepDown) || pressed(event, KEYS.nextCell)) {
        step(1);
        return true;
      }
      if (pressed(event, KEYS.extendUp)) {
        step(-1, true);
        return true;
      }
      if (pressed(event, KEYS.extendDown)) {
        step(1, true);
        return true;
      }
      if (chosen.length === 1 && pressed(event, KEYS.editCell)) {
        enter(present(chosenKeys[0], 'chosenKeys[0]'));
        return true;
      }
      if (pressed(event, KEYS.leaveCell) && chosen.length) {
        pick('');
        return true;
      }
      return false;
    },
  };
  /* the context menu: of the cell right-clicked, with the others chosen, and else of the notebook */
  const menu = (event: MouseEvent, cell?: Cell): void => {
    event.preventDefault();
    event.stopPropagation();
    if (cell && !chosenKeys.includes(cellKey(cell))) {
      pick(cellKey(cell));
    }
    const entries = cell ? cellActionsFor(cell) : notebookActions();
    host.shell.menu(entries, event.clientX, event.clientY);
  };
  /* the actions of a cell right-clicked before the choice redraws: worked out, and run, with that cell chosen, as
     menu() chooses it; this drawing's list of chosen cells is not kept back, or a line would act on the old choice */
  const cellActionsFor = (cell: Cell): MenuEntry[] => {
    if (!chosenKeys.includes(cellKey(cell))) {
      chosen.splice(0, chosen.length, cell.index);
    }
    return cellActions();
  };
  /* a click on a cell chooses it; with Shift the cells between, with Ctrl one more */
  const click = (event: MouseEvent, cell: Cell): void => {
    const key = cellKey(cell);
    if (event.shiftKey && chosen.length) {
      const from = present(chosen[0], 'chosen[0]');
      const range = notebook.cells.slice(Math.min(from, cell.index), Math.max(from, cell.index) + 1).map(cellKey);
      pick(pickedOf(range));
    } else if (event.ctrlKey || event.metaKey) {
      pick(pickedOf(chosenKeys.includes(key) ? chosenKeys.filter(one => one !== key) : [...chosenKeys, key]));
    } else if (editing !== key) {
      pick(key);
    }
  };
  return { keys, menu, click };
}
