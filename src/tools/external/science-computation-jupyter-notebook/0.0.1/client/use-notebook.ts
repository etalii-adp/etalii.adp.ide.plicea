/* What the notebook does: its cells, the caret between them, the clipboard, undo and the properties. */
import {
  type Deleted,
  type DrawnNotebook,
  type NotebookShown,
  indexesOf,
  jsonOf,
  keyAt,
  landingIn,
  pasted,
} from './opened';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cellKey, indexOfKey, readOf, saidOf } from './shared';
import {
  KEYS,
  type KeyScope,
  type MenuEntry,
  idsOf,
  pickedOf,
  pressed,
  twice,
} from '../../../../../core/client/common/tool/kit';
import { present } from '../../../../../core/platform/present';
import { type Cell, type CellKind, readNotebook } from '../format/model';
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
} from '../format/edit';
import { givenIds, upgraded } from '../format/upgrade';
import { runningOf, useSession } from './run-cells';

/* what was cut or copied: the cells' JSON as they are written, kept in this page */
let copied: readonly string[] = [];

/** What Notebook shows and what its events do, worked out before it is drawn. */
export function useNotebook(shown: NotebookShown): DrawnNotebook {
  const { host, item, doc, picked, pick, locked, change, up } = shown;
  /* the cell typed in (edit mode), and what is typed in it that is not written yet */
  const [editing, edit] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const deleted = useRef<Deleted[]>([]);
  const chord = useRef({ at: 0, keys: '' });
  const column = useRef<HTMLDivElement>(null);
  /* where what is being dragged would land, while it is dragged over the cells: a line is drawn there */
  const [landing, land] = useState<number | null>(null);
  /* the running of the notebook's cells (run-cells.ts), drawn again whenever it changes */
  const session = useSession(item.id);
  /* an entry dragged from the Toolbox follows the pointer, and the document area is marked while it is over it; a drag
     ended with Escape leaves the area unmarked, so the next move of the pointer takes the line away */
  useEffect(() => {
    const move = (event: PointerEvent): void => {
      const own = column.current;
      if (!own || !own.closest('.tx-over')) {
        land(null);
        return;
      }
      const box = own.getBoundingClientRect();
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      land(inside ? landingIn(own, event.clientY) : null);
    };
    const done = (): void => {
      land(null);
    };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', done, true);
    addEventListener('pointercancel', done, true);
    return () => {
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', done, true);
      removeEventListener('pointercancel', done, true);
    };
  }, []);
  const read = doc ? readOf(doc.text) : null;

  /* what is wrong is listed in the Problems while the notebook shows; picking one there chooses its cell */
  const findings = read?.findings ?? [];
  useEffect(() => {
    host.problems.report(
      item,
      findings.map(finding => {
        const cell = finding.cell ? read?.notebook.cells[finding.cell.index] : undefined;
        return {
          severity: finding.severity,
          message: `${finding.message} (line ${finding.line})`,
          ...(cell
            ? {
                select: () => {
                  pick(cellKey(cell));
                },
              }
            : {}),
        };
      }),
    );
  });
  useEffect(
    () => () => {
      host.problems.report(item, []);
    },
    [item.id],
  );
  /* a cell that is chosen is scrolled into view, as a link that opens the notebook at it asks */
  const chosenKeys = idsOf(picked);
  const first = chosenKeys[0];
  useEffect(() => {
    if (!first) {
      return;
    }
    const element = column.current?.querySelector<HTMLElement>(`[data-cell="${CSS.escape(first)}"]`);
    element?.scrollIntoView({ block: 'nearest' });
  }, [first]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  if (!doc || !read) {
    return { stop: 0 as const };
  }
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
        box.text = done.text;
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
    copied = indexes.map(index => jsonOf(doc.text, present(notebook.cells[index], 'notebook.cells[index]')));
    if (cut) {
      remove();
    } else {
      host.shell.toast(`Copied ${indexes.length} cell${indexes.length === 1 ? '' : 's'}`);
    }
  };
  const paste = (): void => {
    if (!copied.length) {
      return;
    }
    const at = chosen.length
      ? present(chosen[chosen.length - 1], 'chosen[chosen.length - 1]') + 1
      : notebook.cells.length;
    const cells = copied;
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

  /* what can be done to the chosen cells, for their context menu and their keys */
  const cellActions = (): MenuEntry[] => {
    const one = chosen.length === 1 ? notebook.cells[present(chosen[0], 'chosen[0]')] : undefined;
    const codes = chosen.some(index => notebook.cells[index]?.type === 'code');
    const link = one ? host.links.entry(item, cellKey(one), no) : null;
    return [
      ...running.cellEntries(codes),
      '-',
      {
        label: 'Insert Cell Above',
        icon: 'plus',
        shortcut: KEYS.cellAbove,
        disabled: no,
        action: () => {
          insert('above');
        },
      },
      {
        label: 'Insert Cell Below',
        icon: 'plus',
        shortcut: KEYS.cellBelow,
        disabled: no,
        action: () => {
          insert('below');
        },
      },
      '-',
      {
        label: 'Change Type',
        icon: 'code',
        disabled: no,
        submenu: [
          {
            label: 'Code',
            icon: 'code',
            shortcut: KEYS.toCode,
            action: () => {
              retype('code');
            },
          },
          {
            label: 'Markdown',
            icon: 'text',
            shortcut: KEYS.toMarkdown,
            action: () => {
              retype('markdown');
            },
          },
          {
            label: 'Raw',
            icon: 'braces',
            shortcut: KEYS.toRaw,
            action: () => {
              retype('raw');
            },
          },
        ],
      },
      {
        label: 'Merge Cells',
        icon: 'merge',
        shortcut: KEYS.mergeCells,
        disabled:
          no ??
          (chosen.length > 1 || (chosen.length === 1 && present(chosen[0], 'chosen[0]') + 1 < notebook.cells.length)
            ? null
            : 'Choose the cells to merge'),
        action: merge,
      },
      {
        label: 'Clear Outputs',
        icon: 'x',
        disabled: no ?? (codes ? null : 'Only code cells have outputs'),
        action: () => {
          clearAll(chosen);
        },
      },
      '-',
      {
        label: 'Cut Cells',
        shortcut: KEYS.cutCells,
        disabled: no,
        action: () => {
          copy(true);
        },
      },
      {
        label: 'Copy Cells',
        icon: 'copy',
        shortcut: KEYS.copyCells,
        action: () => {
          copy(false);
        },
      },
      {
        label: 'Paste Cells Below',
        icon: 'copy',
        shortcut: KEYS.pasteCells,
        disabled: no ?? (copied.length ? null : 'Nothing was copied'),
        action: paste,
      },
      ...(link ? ['-' as const, link] : []),
      '-',
      {
        label: 'Move Up',
        shortcut: KEYS.moveUp,
        disabled: no ?? (chosen[0] ? null : 'At the top'),
        action: () => {
          move(-1);
        },
      },
      {
        label: 'Move Down',
        shortcut: KEYS.moveDown,
        disabled:
          no ??
          (present(chosen[chosen.length - 1], 'chosen[chosen.length - 1]') < notebook.cells.length - 1
            ? null
            : 'At the bottom'),
        action: () => {
          move(1);
        },
      },
      '-',
      { label: 'Delete Cells', icon: 'trash', shortcut: KEYS.deleteCells, disabled: no, action: remove },
      {
        label: 'Undo Cell Deletion',
        icon: 'undo',
        shortcut: KEYS.undeleteCells,
        disabled: no ?? (deleted.current.length ? null : 'No cells were deleted'),
        action: undelete,
      },
    ];
  };
  /* what can be done to the notebook as a whole, for the menu where no cell is chosen */
  const notebookActions = (): MenuEntry[] => {
    const older = (notebook.major ?? 4) < 4 || (notebook.minor ?? 0) < 5;
    const idless = findings.some(finding => finding.fix === 'give-ids' || finding.fix === 'new-ids');
    return [
      ...running.actions(),
      '-',
      {
        label: 'Insert Cell Below',
        icon: 'plus',
        shortcut: KEYS.cellBelow,
        disabled: no,
        action: () => {
          insert('below');
        },
      },
      {
        label: 'Paste Cells Below',
        icon: 'copy',
        shortcut: KEYS.pasteCells,
        disabled: no ?? (copied.length ? null : 'Nothing was copied'),
        action: paste,
      },
      '-',
      {
        label: 'Clear All Outputs',
        icon: 'x',
        disabled:
          no ??
          (notebook.cells.some(cell => cell.outputs.length || cell.count !== null) ? null : 'No cell has outputs'),
        action: () => {
          clearAll();
        },
      },
      {
        label: 'Upgrade Notebook',
        icon: 'check',
        disabled: no ?? (older ? null : 'The notebook is of nbformat 4.5'),
        action: () => {
          run(text => ({ text: upgraded(text) }));
        },
      },
      {
        label: 'Give Every Cell Its Own Id',
        icon: 'check',
        disabled: no ?? (idless ? null : 'Every cell has an id of its own'),
        action: () => {
          run(text => ({ text: givenIds(text) }));
        },
      },
      {
        label: 'Undo Cell Deletion',
        icon: 'undo',
        shortcut: KEYS.undeleteCells,
        disabled: no ?? (deleted.current.length ? null : 'No cells were deleted'),
        action: undelete,
      },
    ];
  };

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
          const area = event.target as HTMLTextAreaElement;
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
  /* the actions of a cell right-clicked before the choice redraws: worked out with that cell chosen */
  const cellActionsFor = (cell: Cell): MenuEntry[] => {
    if (chosenKeys.includes(cellKey(cell))) {
      return cellActions();
    }
    const was = chosen.splice(0, chosen.length, cell.index);
    const entries = cellActions();
    chosen.splice(0, chosen.length, ...was);
    return entries;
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
