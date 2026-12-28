/* The Commit tool window, and "Commit" and "Rollback" wherever they are asked for. Its tab "Shelf" is drawn by
   shelf.ts. */
import { act, dialog, own, project, toast } from '../../../ide-git/0.0.1/client/public';
import { type CommitLine, type CommitList, type CommitRow, byRepository, fileKey } from './commit-shared';
import {
  $,
  $$,
  type Changelist,
  type Done,
  type FileOf,
  type Item,
  type Vcs,
} from '../../../../../core/client/common/tool/kit';
import { CHANGES } from '../../../../../core/storage/changes';
import { h } from 'preact';
import { DeleteNew, MoveForm, RollbackForm } from './commit.tsx';
import { ChangelistForm } from './commit-window.tsx';
import { nth } from '../../../../../core/platform/present';

/* what this module keeps for itself and draws from; the part that draws it reads it */
export const mine = own();

/* What a person ticked in or out of the next commit, by item and file. Nothing is in until it is ticked, by its box or
   by asking for "Commit"; what was ticked stays so until it is ticked again or the file is no longer changed. */
const chosen = new Map<string, boolean>();
/* says whether a file is in the commit */
export const chooses = (key: string, value: boolean): void => void chosen.set(key, value);
/* every file a person chose or left out, by its key */
export const everyChosen = (): readonly string[] => [...chosen.keys()];
/* a file is in the commit as its list says */
export const choosesAsBefore = (key: string): boolean => chosen.delete(key);

/* the changelists and items that do not show what is under them, and the row that is selected, each by its key */
const closed = new Set<string>();
/* a row is closed */
export const closesRow = (key: string): void => void closed.add(key);
/* a row is open; whether it was closed */
export const opensRow = (key: string): boolean => closed.delete(key);
/* every row is open */
export const opensEveryRow = (): void => {
  closed.clear();
};

/* how high the commit message is, in pixels: as it starts, and as the bar over it was dragged to */
export const MESSAGE_HEIGHT = 64;

/* The changelists with their files, and the files git does not track below them: those of the project's own repository,
   and then those of each repository a link reads as it is checked out, since each is committed by itself. Where there
   is more than one, each says its repository, which is the row they are under. */
export function listed(): CommitList[] {
  const git = project.git;
  const beside = git.linked.filter(
    one => one.editable && [...git.changes, ...git.unversioned].some(change => change.root === one.id),
  );
  return [
    ...listedOf('', beside.length ? project.info.name : undefined),
    ...beside.flatMap(one => listedOf(one.id, one.name).filter(list => list.groups.length)),
  ];
}
function listedOf(root: string, repository?: string): CommitList[] {
  const git = project.git;
  const changes = git.changes.filter(change => change.root === root);
  const unversioned = git.unversioned.filter(change => change.root === root);
  const known: readonly Changelist[] = git.changelists.length ? git.changelists : [{ ...CHANGES, active: true }];
  const active = known.find(list => list.active) ?? nth(known, 0);
  const lists: CommitList[] = known.map(list => ({
    id: list.id,
    root,
    repository,
    name: list.name,
    active: list === active,
    unversioned: false,
    /* a file that names a changelist that is not there is in the active one */
    groups: changes.flatMap(change => {
      const files = change.files.filter(
        file => (known.some(one => one.id === file.changelist) ? file.changelist : active.id) === list.id,
      );
      return files.length ? [{ item: change.item, files }] : [];
    }),
  }));
  if (unversioned.length) {
    lists.push({
      id: '',
      root,
      repository,
      name: 'Unversioned Files',
      active: false,
      unversioned: true,
      groups: unversioned,
    });
  }
  return lists;
}

export const ticked = (itemId: string, file: string): boolean => chosen.get(fileKey(itemId, file)) ?? false;

/* the rows that show: where there is more than one repository, each repository and under it, where it is open, its
   changelists; a changelist, the items under it where it is open, and the files of an item that is */
export function shownOf(lists: readonly CommitList[]): CommitLine[] {
  const lines: CommitLine[] = [];
  for (const part of byRepository(lists)) {
    const under = part.repository !== undefined;
    if (under) {
      const key = 'r:' + part.root;
      const open = !closed.has(key);
      const first = nth(part.lists, 0);
      const ticks = part.lists.flatMap(one =>
        one.list.groups.flatMap(group => group.files.map(file => ticked(group.item.id, file.file))),
      );
      lines.push({ key, row: { list: first.at, repository: true }, list: first.list, repository: true, open, ticks });
      if (!open) {
        continue;
      }
    }
    for (const one of part.lists) {
      listLines(lines, one.list, one.at, under);
    }
  }
  return lines;
}
function listLines(lines: CommitLine[], list: CommitList, l: number, under: boolean): void {
  const at = `${list.root}:${list.id}`;
  const key = 'l:' + at;
  const open = !closed.has(key);
  const ticks = list.groups.flatMap(group => group.files.map(file => ticked(group.item.id, file.file)));
  lines.push({ key, row: { list: l }, list, under, open, ticks });
  if (!open) {
    return;
  }
  list.groups.forEach((group, g) => {
    const of = `g:${at}:${group.item.id}`;
    const shows = !closed.has(of);
    const inGroup = group.files.map(file => ticked(group.item.id, file.file));
    lines.push({ key: of, row: { list: l, group: g }, list, under, group, open: shows, ticks: inGroup });
    if (shows) {
      group.files.forEach((file, f) =>
        lines.push({
          key: `f:${at}:${fileKey(group.item.id, file.file)}`,
          row: { list: l, group: g, file: f },
          list,
          under,
          group,
          file,
          open: false,
          ticks: [nth(inGroup, f)],
        }),
      );
    }
  });
}

/* the files of a row: of a repository, of a changelist, of an item in it, or the one file */
export function filesOf(lists: readonly CommitList[], row: CommitRow): Rolled[] {
  const list = nth(lists, row.list);
  if (row.repository) {
    return lists.flatMap((one, l) => (one.root === list.root ? filesOf(lists, { list: l }) : []));
  }
  const groups = row.group === undefined ? list.groups : [nth(list.groups, row.group)];
  return groups.flatMap(group =>
    (row.file === undefined ? group.files : [nth(group.files, row.file)]).map(file => ({
      item: group.item,
      file: file.file,
      vcs: file.vcs,
    })),
  );
}

/* the files of a repository that git tracks: one it does not track has no change to take back */
export const trackedOf = (lists: readonly CommitList[], root: string): Rolled[] =>
  lists.flatMap((one, l) => (one.root === root && !one.unversioned ? filesOf(lists, { list: l }) : []));

/* shows the tool window again, and everything else that reads what git says */
export function shown(): void {
  mine.changed();
}

/* Carries a command out and draws what it changed. */
export const carryOut = (command: Promise<Done>): void => {
  void act(command).then(done => {
    if (done) {
      shown();
    }
  });
};

/* asks git again what is changed */
export const refresh = (): void => void project.git.load().then(shown);

/* "Rollback": a dialog with every change, of which the ones that were asked for are ticked, that takes the changes
   of the ticked ones back */
export function rollback(asked: readonly FileOf[]): void {
  const lists = listed().filter(list => !list.unversioned && list.groups.length);
  if (!lists.length) {
    toast('There are no local changes to roll back.');
    return;
  }
  const every = lists.flatMap((_, l) => filesOf(lists, { list: l }));
  dialog(
    'Rollback Changes',
    h(RollbackForm, { lists, asked: new Set(asked.map(one => fileKey(one.item.id, one.file))) }),
    'Rollback',
    form => {
      const keys = new Set($$<HTMLInputElement>('input[data-k]:checked', form).map(box => box.dataset.k));
      const picked = every.filter(one => keys.has(fileKey(one.item.id, one.file)));
      if (picked.length) {
        carryOut(project.git.rollback(picked, $<HTMLInputElement>('#rb-del', form).checked));
      }
    },
    'Close',
  );
}

/* every changed file git tracks */
export const everyChange = (): Rolled[] =>
  project.git.changes.flatMap(change =>
    change.files.map(file => ({ item: change.item, file: file.file, vcs: file.vcs })),
  );

/* whether the files of a row are all new: added to git and never committed, or not tracked by it at all. Only such
   files are deleted from the Commit part, since no commit keeps them and nothing else would. */
export const allNew = (list: CommitList, files: readonly Rolled[]): boolean =>
  files.length > 0 && (list.unversioned || files.every(file => file.vcs === 'A'));

/* "Delete": new files are deleted from disk, once it is confirmed; git forgets an added one first */
export function deleteNew(files: readonly Rolled[]): void {
  dialog(
    files.length === 1 ? 'Delete File' : 'Delete Files',
    h(DeleteNew, { files: files.map(one => one.file) }),
    'Delete',
    () => {
      carryOut(project.git.rollback(files, true));
    },
  );
}

/* the changelist of a name, as it is listed */
const named = (name: string): CommitList | undefined =>
  listed().find(list => !list.unversioned && !list.root && list.name.toLowerCase() === name.trim().toLowerCase());

/* Asks for the name of a new changelist. */
export function newChangelist(): void {
  dialog('New Changelist', h(ChangelistForm, { name: '', asksActive: true }), 'OK', form => {
    carryOut(
      project.git.addChangelist($<HTMLInputElement>('#cl-n', form).value, $<HTMLInputElement>('#cl-a', form).checked),
    );
  });
}

/* Asks for another name of a changelist. */
export function editChangelist(list: CommitList): void {
  dialog('Edit Changelist', h(ChangelistForm, { name: list.name, asksActive: false }), 'OK', form => {
    carryOut(project.git.renameChangelist(list.id, $<HTMLInputElement>('#cl-n', form).value));
  });
}

/* "Move to Another Changelist": to one that is there, or to a new one of the name that is typed */
export function moveToAnother(from: CommitList, files: readonly FileOf[]): void {
  const lists = listed().filter(list => !list.unversioned && !list.root);
  const first = lists.find(list => list.id !== from.id);
  dialog(
    'Move to Another Changelist',
    h(MoveForm, { names: lists.map(list => list.name), name: first?.name ?? '' }),
    'OK',
    form => {
      const name = $<HTMLInputElement>('#mv-n', form).value;
      const active = $<HTMLInputElement>('#mv-a', form).checked;
      const git = project.git;
      void (async () => {
        const there = named(name);
        if (!there && !(await act(git.addChangelist(name, active)))) {
          return;
        }
        if (there && active && !there.active && !(await act(git.setActiveChangelist(there.id)))) {
          return;
        }
        const to = named(name);
        if (to) {
          await act(git.moveToChangelist(files, to.id));
        }
        shown();
      })();
    },
  );
}

/* a file whose changes can be taken back: the item it is of, its path in that item's folder, and what git says of it */
export interface Rolled {
  readonly item: Item;
  readonly file: string;
  readonly vcs: Vcs;
}
