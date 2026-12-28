/* What a person does with the cells of a notebook. */
import { type NotebookShown, indexesOf, jsonOf, keyAt, pasted } from '../opened';
import { type Read, cellKey, guarded, indexOfKey, saidOf } from '../shared';
import { present } from '../../../../../../core/platform/present';
import { type Cell, type CellKind, type Notebook, readNotebook } from '../../format/model';
import {
  addCell,
  clearOutputs,
  mergeCells,
  moveCells,
  removeCells,
  setHidden,
  setSource,
  setType,
  splitCell,
} from '../../format/edit';
import { pickedOf } from '../../../../../../core/client/portal/tool/kit';
import { copied } from './notebook-shared';
import { type Running, runningOf } from '../running/run-cells';
import type { NotebookState } from './notebook-state';

/** What the other parts of the page take from here. */
export interface NotebookOperationsParts {
  readonly chosen: number[];
  readonly notebook: Notebook;
  readonly no: 'The notebook cannot be changed.' | null;
  readonly running: Running;
  readonly insert: (where: 'above' | 'below', cellType?: CellKind) => void;
  readonly retype: (cellType: CellKind) => void;
  readonly merge: () => void;
  readonly clearAll: (indexes?: readonly number[]) => void;
  readonly copy: (cut: boolean) => void;
  readonly paste: () => void;
  readonly move: (by: -1 | 1) => void;
  readonly remove: () => void;
  readonly undelete: () => void;
  readonly run: (operation: (text: string) => { text: string; pick?: string }, keep?: string) => void;
  readonly leave: () => void;
  readonly split: (key: string, line: number) => void;
  readonly step: (by: number, extend?: boolean) => void;
  readonly enter: (key: string) => void;
  readonly type: (key: string, text: string) => void;
  readonly sourceOf: (cell: Cell) => string;
  readonly writeDraft: () => void;
  readonly moveTo: (keys: readonly string[], before: number) => void;
  readonly hide: (cell: Cell, what: 'source' | 'outputs', hidden: boolean) => void;
}

/* what it is handed */
interface NotebookOperationsPartsGiven {
  readonly read: Read;
  readonly doc: { readonly text: string };
}

/** What a person does with the cells of a notebook. */
export function makeNotebookOperations(
  { read, doc }: NotebookOperationsPartsGiven,
  shown: NotebookShown,
  {
    locked,
    chosenKeys,
    change,
    picked,
    host,
    item,
    timer,
    draft,
    setDraft,
    pick,
    edit,
    column,
    deleted,
    session,
    editing,
  }: NotebookState,
): NotebookOperationsParts {
  const { notebook } = read;
  const no = locked ? 'The notebook cannot be changed.' : null;
  const chosen = indexesOf(notebook, chosenKeys);
  /* changes the text by an operation as one step of Undo; what it answers is chosen afterwards */
  const run = (operation: (text: string) => { text: string; pick?: string }, keep?: string): void => {
    if (locked) {
      return;
    }
    let made: string | undefined;
    void change(
      box => {
        const done = operation(box.text);
        made = done.pick;
        box.text = guarded(box.text, done.text);
      },
      () => made ?? keep ?? picked,
    ).catch((error: unknown) => {
      host.problems.failed(item, saidOf(error));
    });
  };
  /* what is typed in a cell is written once the typing stops for a moment, or when the cell is left */
  const writeDraft = (): void => {
    clearTimeout(timer.current);
    const now = draft;
    if (!now) {
      return;
    }
    const index = indexOfKey(notebook, now.key);
    if (index === undefined || present(notebook.cells[index], 'notebook.cells[index]').source === now.text) {
      setDraft(null);
      return;
    }
    run(text => {
      const at = indexOfKey(readNotebook(text), now.key);
      if (at === undefined) {
        throw new Error('The cell typed in is no longer there.');
      }
      return { text: setSource(text, at, now.text) };
    });
    setDraft(null);
  };
  const type = (key: string, text: string): void => {
    setDraft({ key, text });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      run(now => {
        const at = indexOfKey(readNotebook(now), key);
        if (at === undefined) {
          throw new Error('The cell typed in is no longer there.');
        }
        return { text: setSource(now, at, text) };
      });
      setDraft(current => (current?.key === key && current.text === text ? null : current));
    }, 700);
  };
  const sourceOf = (cell: Cell): string => (draft && draft.key === cellKey(cell) ? draft.text : cell.source);
  const enter = (key: string): void => {
    if (locked) {
      return;
    }
    pick(key);
    edit(key);
  };
  const leave = (): void => {
    writeDraft();
    edit(null);
    column.current?.focus();
  };
  /* the cells as they are about to change: chosen ones, else the one typed in */
  const targets = (): number[] => (chosen.length ? chosen : []);
  const insert = (where: 'above' | 'below', cellType: CellKind = 'code'): void => {
    const at =
      where === 'above'
        ? (chosen[0] ?? 0)
        : chosen.length
          ? present(chosen[chosen.length - 1], 'chosen[chosen.length - 1]') + 1
          : notebook.cells.length;
    run(text => {
      const done = addCell(text, at, cellType);
      return { text: done.text, pick: keyAt(done.text, at) };
    });
  };
  const retype = (cellType: CellKind): void => {
    run(text => {
      let now = text;
      for (const index of targets()) {
        now = setType(now, index, cellType);
      }
      return { text: now };
    });
  };
  const remove = (): void => {
    const indexes = targets();
    if (!indexes.length) {
      return;
    }
    deleted.current = [
      ...deleted.current.slice(-19),
      {
        at: present(indexes[0], 'indexes[0]'),
        cells: indexes.map(index => jsonOf(doc.text, present(notebook.cells[index], 'notebook.cells[index]'))),
      },
    ];
    const next = Math.min(present(indexes[0], 'indexes[0]'), notebook.cells.length - indexes.length - 1);
    run(text => {
      const now = removeCells(text, indexes);
      return { text: now, pick: next >= 0 ? keyAt(now, next) : '' };
    });
  };
  const undelete = (): void => {
    const last = deleted.current.pop();
    if (!last) {
      return;
    }
    run(text => {
      const now = pasted(text, last.at, last.cells);
      return { text: now, pick: pickedOf(last.cells.map((_, i) => keyAt(now, last.at + i))) };
    });
  };
  const copy = (cut: boolean): void => {
    const indexes = targets();
    if (!indexes.length) {
      return;
    }
    copied.cells = indexes.map(index => jsonOf(doc.text, present(notebook.cells[index], 'notebook.cells[index]')));
    if (cut) {
      remove();
    } else {
      host.shell.toast(`Copied ${indexes.length} cell${indexes.length === 1 ? '' : 's'}`);
    }
  };
  const paste = (): void => {
    if (!copied.cells.length) {
      return;
    }
    const at = chosen.length
      ? present(chosen[chosen.length - 1], 'chosen[chosen.length - 1]') + 1
      : notebook.cells.length;
    const cells = copied.cells;
    run(text => {
      const now = pasted(text, at, cells);
      return { text: now, pick: pickedOf(cells.map((_, i) => keyAt(now, at + i))) };
    });
  };
  const merge = (): void => {
    const indexes =
      chosen.length > 1
        ? chosen
        : chosen.length === 1 && present(chosen[0], 'chosen[0]') + 1 < notebook.cells.length
          ? [present(chosen[0], 'chosen[0]'), present(chosen[0], 'chosen[0]') + 1]
          : [];
    if (indexes.length < 2) {
      return;
    }
    run(text => {
      const now = mergeCells(text, indexes);
      return { text: now, pick: keyAt(now, present(indexes[0], 'indexes[0]')) };
    });
  };
  const split = (key: string, line: number): void => {
    writeDraft();
    run(text => {
      const at = indexOfKey(readNotebook(text), key);
      if (at === undefined) {
        throw new Error('The cell is no longer there.');
      }
      const done = splitCell(text, at, line);
      return { text: done.text, pick: keyAt(done.text, at + 1) };
    });
    edit(null);
  };
  const move = (by: -1 | 1): void => {
    const indexes = targets();
    if (!indexes.length) {
      return;
    }
    const to =
      by < 0
        ? present(indexes[0], 'indexes[0]') - 1
        : present(indexes[indexes.length - 1], 'indexes[indexes.length - 1]') + 2;
    if (to < 0 || to > notebook.cells.length) {
      return;
    }
    run(text => ({ text: moveCells(text, indexes, to) }));
  };
  const moveTo = (keys: readonly string[], before: number): void => {
    const indexes = indexesOf(notebook, keys);
    if (!indexes.length) {
      return;
    }
    run(text => ({ text: moveCells(text, indexes, before) }));
  };
  const step = (by: number, extend = false): void => {
    if (!notebook.cells.length) {
      return;
    }
    const from = by < 0 ? (chosen[0] ?? notebook.cells.length) : (chosen[chosen.length - 1] ?? -1);
    const to = Math.max(0, Math.min(notebook.cells.length - 1, from + by));
    const key = cellKey(present(notebook.cells[to], 'notebook.cells[to]'));
    pick(extend ? pickedOf([...new Set([...chosenKeys, key])]) : key);
  };
  const clearAll = (indexes?: readonly number[]): void => {
    run(text => ({ text: clearOutputs(text, indexes) }));
  };
  /* collapses or expands a cell's input or outputs, in the notebook's own fields (FR-026) */
  const hide = (cell: Cell, what: 'source' | 'outputs', hidden: boolean): void => {
    run(text => {
      const at = indexOfKey(readNotebook(text), cellKey(cell));
      if (at === undefined) {
        throw new Error('The cell is no longer there.');
      }
      return { text: setHidden(text, at, what, hidden) };
    });
  };
  const running = runningOf(session, {
    shown,
    notebook,
    chosen,
    chosenKeys,
    editing,
    no,
    writeDraft,
    sourceOf,
    leaveTyped: () => {
      edit(null);
      column.current?.focus();
    },
    run,
    insertBelow: () => {
      insert('below');
    },
    keyAt,
  });
  return {
    chosen,
    notebook,
    no,
    running,
    insert,
    retype,
    merge,
    clearAll,
    copy,
    paste,
    move,
    remove,
    undelete,
    run,
    leave,
    split,
    step,
    enter,
    type,
    sourceOf,
    writeDraft,
    moveTo,
    hide,
  };
}
