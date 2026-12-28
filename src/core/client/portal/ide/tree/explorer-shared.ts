/* What explorer.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Severity, Problem } from '../types';
import type { KeyScope } from '../../keys';
import type { Item } from '../types';
import type { Collaborator } from '../../../contract/contract';
import { asFile } from '../model/shown-items';
import { storedAsFiles, disabledBy } from '../model';
import { KINDS } from '../kinds';
import { worstSeverity } from '../severity';
import { gitPart } from '../window/given-parts';
import { nonEmpty, present } from '../../../../platform/present';

/* a row of the tree: an item at its depth, whether it has rows under it and whether those show */
export interface TreeLine {
  item: Item;
  depth: number;
  has: boolean;
  open: boolean;
}

/* The name that is being typed in the tree: what was typed so far, and why the storage refused it when it did. done
   ends the typing, and takes the name when it says so; left is the field losing the focus. */
export interface Naming {
  item: Item;
  draft: string;
  refused: string | null;
  typed: (draft: string) => void;
  done: (apply: boolean) => void;
  left: () => void;
}

/* where a dragged row goes when it is let go over another: into it, or before or after it in its level */
export type Place = 'into' | 'before' | 'after';

export const DROPS = ['drop', 'drop-before', 'drop-after'];

/* how far down a row the pointer is, 0 at its top and 1 at its bottom */
export const depthIn = (event: DragEvent): number => {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  return box.height ? (event.clientY - box.top) / box.height : 0.5;
};

/* what the Explorer asks for; an item is named by its id, and twisty says that the click was on the arrow that opens a
   row */
export interface ExplorerActions {
  search: (text: string) => void;
  click: (id: string, twisty: boolean) => void;
  menu: (id: string, x: number, y: number) => void;
  /* the keys of the Explorer: the commands of the selected item's menu, and the arrows that walk the rows (keys.ts) */
  keys: KeyScope;
  /* a row is taken hold of to be moved, is over another row, which says where it would go there (nothing where it
     cannot), by how far down that row the pointer is, and is let go */
  drag: (id: string) => boolean;
  over: (id: string, y: number) => Place | null;
  drop: (id: string, y: number) => void;
  /* how many take part in an item that this page shares with others, and 0 for one it does not (spec 102) */
  shared: (item: Item) => number;
  /* the others who look at an item now, where several documents are shared together */
  looking: (item: Item) => readonly Collaborator[];
  /* the tree was scrolled */
  scroll: () => void;
}

/* what Row shows and what its events do, worked out before it is drawn */
export function useRow({
  line: { item, depth, has, open },
  selected,
  naming,
  on,
}: {
  line: TreeLine;
  selected: boolean;
  naming: Naming | null;
  on: ExplorerActions;
}): {
  isFile: boolean;
  icon: string;
  severity: Severity | null;
  git: boolean;
  disabled: Problem | undefined;
  item: Item;
  depth: number;
  has: boolean;
  open: boolean;
  selected: boolean;
  naming: Naming | null;
  on: ExplorerActions;
} {
  const isFile = !item.pseudo && asFile(item);
  const box = item.children ?? (!item.pseudo && storedAsFiles(item));
  const icon = item.pseudo
    ? item.entries
      ? 'folder'
      : 'file'
    : isFile
      ? box
        ? 'folder'
        : 'file'
      : (nonEmpty(item.icon) ?? present(KINDS[item.kind], 'KINDS[item.kind]').icon);
  const severity = item.pseudo ? null : worstSeverity(item);
  /* what git says of an item, its status and the branch of a linked repository, only where a tool holds git (page-parts.ts) */
  const git = !!gitPart();
  const disabled = disabledBy(item);
  return { isFile, icon, severity, git, disabled, item, depth, has, open, selected, naming, on };
}
