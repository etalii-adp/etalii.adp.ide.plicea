/* What shelf.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { KeyScope, Shelved, ShelvedFile } from '../../../../../core/client/common/tool/kit';

/* A row of the tab: a shelved change, a file of one, or "Recently Deleted" where it is neither. key names the row for
   as long as it is there; under says that it is under "Recently Deleted". */
export interface ShelfLine {
  readonly key: string;
  readonly shelved?: Shelved;
  readonly file?: ShelvedFile;
  readonly open: boolean;
  readonly under: boolean;
}

/* what the Shelf tab asks for */
export interface ShelfActions {
  select: (line: ShelfLine) => void;
  toggle: (line: ShelfLine) => void;
  menu: (line: ShelfLine, x: number, y: number) => void;
  /* a double click on a row */
  act: (line: ShelfLine) => void;
  /* the keys of the list: the commands of the selected row's menu, and the arrows (keys.ts) */
  keys: KeyScope;
  /* brings the selected row back, without asking */
  silently: () => void;
  unfold: (open: boolean) => void;
}

export const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

export const folderOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));
