/* What commit.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */
import type { Dispatch, StateUpdater } from 'preact/hooks';
import type { KeyScope, Item, ChangedFile, Vcs } from '../../../../../core/client/common/tool/kit';
import { crumbsOf } from '../../../ide-git/0.0.1/client/public';
import { useState } from 'preact/hooks';

/* the files of an item that are changed in one changelist */
export interface CommitGroup {
  readonly item: Item;
  readonly files: readonly ChangedFile[];
}

/* a changelist as the tool window lists it, or the files git does not track */
export interface CommitList {
  readonly id: string;
  /* the repository its files are of: nothing for the project's own, and that of a link by the id of the link; and what
     it is called, where there is more than one to tell apart */
  readonly root: string;
  readonly repository?: string | undefined;
  readonly name: string;
  readonly active: boolean;
  readonly unversioned: boolean;
  readonly groups: readonly CommitGroup[];
}

/* a row of the list: a changelist, an item in it, or a file of that item, each by its place; or, where there is more
   than one repository, the repository of a changelist, which is the row its changelists are under */
export interface CommitRow {
  list: number;
  repository?: boolean;
  group?: number;
  file?: number;
}

/* A row as it shows: what it is of, whether a changelist or an item shows what is under it, and the ticks of its
   files. key names the row for as long as it is there. */
export interface CommitLine {
  readonly key: string;
  readonly row: CommitRow;
  readonly list: CommitList;
  /* the row is the repository of the changelist, and not the changelist */
  readonly repository?: boolean;
  /* the row is under that of its repository, a level further in */
  readonly under?: boolean;
  readonly group?: CommitGroup;
  readonly file?: ChangedFile;
  readonly open: boolean;
  readonly ticks: readonly boolean[];
}

/* a file of an item, in a word that is the same wherever the file is listed */
export const fileKey = (itemId: string, file: string): string => itemId + '/' + file;

/* what the Commit tool window asks for */
export interface CommitActions {
  select: (row: CommitRow) => void;
  /* opens a changelist or an item, or closes it */
  toggle: (row: CommitRow) => void;
  tick: (row: CommitRow, on: boolean) => void;
  /* the menu of a row, at a point */
  menu: (row: CommitRow, x: number, y: number) => void;
  /* a double click on a row */
  act: (row: CommitRow) => void;
  /* the keys of the list: the commands of the selected row's menu, and the arrows (keys.ts) */
  keys: KeyScope;
  message: (text: string) => void;
  /* the messages committed with before, under a button */
  recent: (button: HTMLElement) => void;
  amend: (on: boolean) => void;
  commit: (push: boolean) => void;
  rollback: () => void;
  /* shows the difference of the file that is selected */
  diff: () => void;
  /* asks what becomes of the files in conflict */
  resolve: () => void;
  /* sets the changes of the selected row aside, without asking */
  shelve: () => void;
  refresh: () => void;
  /* every row opened, or every row closed */
  unfold: (open: boolean) => void;
  /* the bar between the changes and the commit message is taken hold of */
  resize: (event: PointerEvent) => void;
}

export const files = (count: number): string => (count === 1 ? '1 file' : `${count} files`);

/* a click on the tick or on the arrow of a row is not one on the row */
export const onRow = (event: MouseEvent): boolean =>
  !(event.target instanceof Element && event.target.closest('input, .tw'));

/* the tabs of the tool window, which are there once something is shelved */
export type CommitTab = 'commit' | 'shelf';

/* where an item is, as the levels over it */
export const whereOf = (item: Item): string =>
  crumbsOf(item)
    .slice(1, -1)
    .map(crumb => crumb.name)
    .join(' › ');

/* Where a file that was renamed or moved was, after its name, as one change: a file that kept its name was moved from
   a folder, one that has another name was renamed from what it was. `was` is from the project's root folder. */
export function movedFrom(file: string, was: string): string {
  const slash = was.lastIndexOf('/');
  const name = was.slice(slash + 1);
  if (name !== file.slice(file.lastIndexOf('/') + 1)) {
    return `renamed from ${was}`;
  }
  return slash < 0 ? 'moved from the root folder' : `moved from ${was.slice(0, slash)}`;
}

export const rowClass = (line: {
  list: CommitList;
  group?: CommitGroup;
  file?: ChangedFile;
  repository?: boolean;
  under?: boolean;
}): string =>
  line.repository
    ? 'cm-r'
    : (line.file ? 'cm-f' : line.group ? 'cm-g' : 'cm-l' + (line.list.active ? ' on' : '')) +
      (line.under ? ' cm-u' : '');

/* a changelist with its place among the lists */
export interface PlacedList {
  readonly list: CommitList;
  readonly at: number;
}

/* a repository with its changelists; one with no name is the only one there is, and is no row */
export interface CommitRepository {
  readonly repository?: string | undefined;
  readonly root: string;
  readonly lists: PlacedList[];
}

/* The changelists by the repository each is of, in their order, where there is more than one repository to tell apart:
   the repository is then the row its changelists are under. Where there is one, they are under nothing. */
export function byRepository(lists: readonly CommitList[]): CommitRepository[] {
  const parts: CommitRepository[] = [];
  lists.forEach((list, at) => {
    const last = parts.at(-1);
    if (last && last.root === list.root && last.repository === list.repository) {
      last.lists.push({ list, at });
    } else {
      parts.push({ repository: list.repository, root: list.root, lists: [{ list, at }] });
    }
  });
  return parts;
}

export const countOf = (lists: readonly CommitList[]): number =>
  lists.reduce((sum, list) => sum + list.groups.reduce((under, one) => under + one.files.length, 0), 0);

/* how a count of files reads by what git says of them; one that got another name counts as modified */
export const COUNTED: ReadonlyArray<readonly [string, readonly Vcs[]]> = [
  ['added', ['A']],
  ['modified', ['M', 'R', 'C']],
  ['deleted', ['D']],
];

export const keysOf = (groups: readonly CommitGroup[]): string[] =>
  groups.flatMap(group => group.files.map(file => fileKey(group.item.id, file.file)));

/* the ticks of such a tree, of which the ones that were asked for are on, and what changes them */
export const useTicks = (
  asked: ReadonlySet<string>,
): [ReadonlySet<string>, (keys: readonly string[], on: boolean) => void] => {
  const [ticked, setTicked] = useState(asked);
  return [
    ticked,
    (keys, on) => {
      setTicked(new Set([...[...ticked].filter(key => !keys.includes(key)), ...(on ? keys : [])]));
    },
  ];
};

/* what Commit is drawn with (useCommit) */
export interface DrawnCommit {
  tracked: boolean;
  file: boolean;
  branch: string;
  operation: string;
  conflicts: number;
  unavailable: string;
  lines: readonly CommitLine[];
  selected: string;
  picked: number;
  message: string;
  amend: boolean;
  recent: number;
  box: number;
  on: CommitActions;
}

/* what Commit shows and what its events do, worked out before it is drawn */
export function useCommit({
  branch,
  operation,
  conflicts,
  unavailable,
  lines,
  selected,
  picked,
  message,
  amend,
  recent,
  box,
  on,
}: {
  /* how high the commit message is, in pixels */
  box: number;
  branch: string;
  operation: string;
  conflicts: number;
  unavailable: string;
  lines: readonly CommitLine[];
  selected: string;
  picked: number;
  message: string;
  amend: boolean;
  recent: number;
  on: CommitActions;
}): DrawnCommit {
  const tracked = lines.some(line => !line.list.unversioned && line.ticks.length);
  const file = lines.some(line => line.key === selected && line.file);
  return {
    tracked,
    file,
    branch,
    operation,
    conflicts,
    unavailable,
    lines,
    selected,
    picked,
    message,
    amend,
    recent,
    box,
    on,
  };
}

/* what ShelveForm shows and what its events do, worked out before it is drawn */
export function useShelveForm({
  lists,
  asked,
  name,
}: {
  lists: readonly CommitList[];
  asked: ReadonlySet<string>;
  name: string;
}): {
  ticked: ReadonlySet<string>;
  tick: (keys: readonly string[], on: boolean) => void;
  lists: readonly CommitList[];
  name: string;
} {
  const [ticked, tick] = useTicks(asked);
  return { ticked, tick, lists, name };
}

/* what RollbackForm is drawn with (useRollbackForm) */
export interface DrawnRollbackForm {
  ticked: ReadonlySet<string>;
  tick: (keys: readonly string[], on: boolean) => void;
  deletes: boolean;
  setDeletes: Dispatch<StateUpdater<boolean>>;
  counts: Array<readonly [number, string]>;
  added: boolean;
  lists: readonly CommitList[];
}

/* what RollbackForm shows and what its events do, worked out before it is drawn */
export function useRollbackForm({
  lists,
  asked,
}: {
  lists: readonly CommitList[];
  asked: ReadonlySet<string>;
}): DrawnRollbackForm {
  const [ticked, tick] = useTicks(asked);
  const [deletes, setDeletes] = useState(false);
  const every = lists.flatMap(list => list.groups.flatMap(group => group.files.map(file => ({ group, file }))));
  const counts = COUNTED.map(
    ([word, states]) =>
      [
        every.filter(one => states.includes(one.file.vcs) && ticked.has(fileKey(one.group.item.id, one.file.file)))
          .length,
        word,
      ] as const,
  ).filter(([count]) => count);
  const added = counts.some(([, word]) => word === 'added');
  return { ticked, tick, deletes, setDeletes, counts, added, lists };
}
