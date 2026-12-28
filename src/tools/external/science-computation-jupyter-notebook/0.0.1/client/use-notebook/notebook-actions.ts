/* The actions on a cell and on the whole notebook, for its menus and its bar. */
import { KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import { present } from '../../../../../../core/platform/present';
import { cellKey } from '../shared';
import { copied } from './notebook-shared';
import { givenIds, upgraded } from '../../format/upgrade';
import type { NotebookOperationsParts } from './notebook-operations';
import type { NotebookState } from './notebook-state';

/** What the other parts of the page take from here. */
export interface NotebookActionsParts {
  readonly cellActions: () => MenuEntry[];
  readonly notebookActions: () => MenuEntry[];
}

/** The actions on a cell and on the whole notebook, for its menus and its bar. */
export function makeNotebookActions(
  {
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
  }: NotebookOperationsParts,
  { host, item, deleted, findings }: NotebookState,
): NotebookActionsParts {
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
        disabled: no ?? (copied.cells.length ? null : 'Nothing was copied'),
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
        disabled: no ?? (copied.cells.length ? null : 'Nothing was copied'),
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
  return { cellActions, notebookActions };
}
