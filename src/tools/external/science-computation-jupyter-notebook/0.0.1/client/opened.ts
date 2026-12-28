/* Editor: a Jupyter notebook (etalii.adp spec 123). Its cells show in one column, in order (opened.tsx): a code cell
   with its run count in the gutter, its code coloured in the notebook's language and the outputs its last run left; a
   Markdown cell drawn as it reads, with its formulas and attachments; a raw cell as its text. It is worked as Jupyter
   is (FR-027, FR-028): cells are chosen (command mode), and Enter, a double click or a click into a cell's text types in
   it (edit mode), which Escape leaves; the keys of the Keymap's notebook commands insert, delete, retype, cut, copy,
   paste, merge and split cells. The Toolbox adds cells, the Properties change what is chosen (properties.ts), a right
   click opens its menu, and what is wrong is listed in the Problems and marked on its cell.

   Every change is made in the text of the file by splices (format/edit.ts), as one step of Undo, so the file stays as
   Jupyter writes it, and two people who share it change it together as text (spec 102). What is typed in a cell is
   written a moment after the typing stops, or when the cell is left. */
import {
  type KeyScope,
  type MenuEntry,
  type Shown,
  type Tool,
  type ToolboxGroup,
  idsOf,
  toolBy,
} from '../../../../../core/client/portal/tool/kit';
import type { NotebookBox } from '../document';
import { type RefObject, type VNode, h } from 'preact';
import { newEmptyFile } from '../disk/starter';
import { typeOfEntry } from './toolbox';
import { addCell, editable, removeCells } from '../format/edit';
import { type Read, cellKey, indexOfKey, readOf, saidOf } from './shared';
import { present } from '../../../../../core/platform/present';
import { type Cell, type Notebook, readNotebook } from '../format/model';
import { sheetOf } from './properties';
import type { Dispatch, StateUpdater } from 'preact/hooks';
import { applied, insertedInto, layoutOf } from '../format/write';
import { givenIds } from '../format/upgrade';
import type { RunState } from './running/running';
import { followElements } from './follow';

/* the props the template is drawn with */
export type NotebookShown = Shown<NotebookBox> & { groups: readonly ToolboxGroup[] };

/* the tool, drawn with the components of its template (opened.tsx), which hands them in with the Toolbox's groups */
/* Where something let go at a height of the page lands in a column of cells: before the first cell whose middle is
   below it, or at the end. A drag from the Toolbox and a drag of cells both land by it, and the line drawn while
   dragging shows the same place. */
export const landingIn = (column: Element, y: number): number => {
  const cells = [...column.querySelectorAll<HTMLElement>(':scope > .jn-cell')];
  const at = cells.findIndex(cell => {
    const box = cell.getBoundingClientRect();
    return y < box.top + box.height / 2;
  });
  return at < 0 ? cells.length : at;
};
/* the column of cells under a point of the page, if any */
const columnAt = (x: number, y: number): Element | null =>
  document.elementFromPoint(x, y)?.closest('.jn-column') ?? null;

export const viewWith = ({
  Notebook,
  toolboxGroups,
}: {
  Notebook: (props: NotebookShown) => VNode;
  toolboxGroups: () => readonly ToolboxGroup[];
}): Tool =>
  toolBy(host => {
    const groups = toolboxGroups();
    return host.shell.editor<NotebookBox>({
      text: true,
      View: given => h(Notebook, { ...given, groups }) as VNode,
      empty: () => ({ text: newEmptyFile() }),
      follow: followElements,
      onto: 'the notebook',
      offers: groups,
      search: 'Search cells',
      /* an entry that is dropped is a new cell where it was let go; one that is double-clicked comes after the cell that
         is chosen, else at the end */
      add: (box, { entry, picked, item, dropped }) => {
        const type = typeOfEntry(entry);
        if (!type) {
          return picked;
        }
        try {
          const notebook = editable(box.text);
          const chosen = idsOf(picked)
            .map(key => indexOfKey(notebook, key))
            .filter((one): one is number => one !== undefined);
          const column = dropped ? columnAt(dropped.x, dropped.y) : null;
          const at = column
            ? landingIn(column, present(dropped, 'dropped').y)
            : chosen.length
              ? Math.max(...chosen) + 1
              : notebook.cells.length;
          const done = addCell(box.text, at, type);
          box.text = done.text;
          return keyAt(done.text, at);
        } catch (error) {
          host.problems.failed(item, saidOf(error));
          return picked;
        }
      },
      selection: {
        all: doc => readOf(doc.text).notebook.cells.map(cellKey),
        remove: (box, elements) => {
          const notebook = readNotebook(box.text);
          box.text = removeCells(box.text, indexesOf(notebook, elements));
        },
      },
      sheet: sheetOf,
    });
  });

/* the key of the cell at an index of a text */
export const keyAt = (text: string, index: number): string => {
  const cell = readNotebook(text).cells[index];
  return cell ? cellKey(cell) : '';
};
/* the indexes of the cells keys name, in order */
export const indexesOf = (notebook: ReturnType<typeof readNotebook>, keys: readonly string[]): number[] =>
  keys
    .map(key => indexOfKey(notebook, key))
    .filter((one): one is number => one !== undefined)
    .sort((a, b) => a - b);
/* the cells taken away last, with where they stood, for Undo Cell Deletion */
export interface Deleted {
  readonly at: number;
  readonly cells: readonly string[];
}

/* what Notebook is drawn with (useNotebook) */
export type DrawnNotebook =
  | {
      stop: 0;
    }
  | {
      stop: 1;
      read: Read;
      notebook: Notebook;
      chosenKeys: string[];
      editing: string | null;
      keys: KeyScope;
      column: RefObject<HTMLDivElement | null>;
      landing: number | null;
      land: Dispatch<StateUpdater<number | null>>;
      running: RunState;
      runActions: () => MenuEntry[];
      pickKernel: (x: number, y: number) => void;
      menu: (event: MouseEvent, cell?: Cell) => void;
      click: (event: MouseEvent, cell: Cell) => void;
      enter: (key: string) => void;
      leave: () => void;
      type: (key: string, text: string) => void;
      sourceOf: (cell: Cell) => string;
      writeDraft: () => void;
      moveTo: (keys: readonly string[], before: number) => void;
      hide: (cell: Cell, what: 'source' | 'outputs', hidden: boolean) => void;
      locked: boolean;
      up: (() => void) | undefined;
      unpick: () => void;
    };

/* the JSON of a cell as the text writes it */
export const jsonOf = (text: string, cell: Cell): string => text.slice(cell.node.start, cell.node.end);

/* cells put back as they were written, at an index; one whose id another cell has now is given a new one */
export function pasted(text: string, at: number, cells: readonly string[]): string {
  let now = text;
  let index = at;
  for (const json of cells) {
    const notebook = editable(now);
    now = applied(now, [
      insertedInto(
        now,
        present(notebook.cellList, 'notebook.cellList'),
        Math.min(index, notebook.cells.length),
        undefined,
        layoutOf(now),
        json,
      ),
    ]);
    index++;
  }
  return givenIds(now);
}

export const TYPES = { code: 'Code', markdown: 'Markdown', raw: 'Raw' } as const;

export const DRAG = 'application/x-plicea-notebook-cells';

/* a text coloured as nothing: its lines only */
export const PLAIN = { endings: [], words: '', comment: /^(.*)()$/, prose: true };
