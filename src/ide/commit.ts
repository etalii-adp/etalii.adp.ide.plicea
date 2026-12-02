/* The Commit tool window, and "Rollback…" wherever it is asked for. */
import { h } from 'preact';
import { $, $$, draw } from '../common/dom';
import { dialog, menu, toast, type MenuEntry } from '../common/popups';
import { CHANGES, type Changelist, type Done, type FileOf } from '../storage';
import { ChangelistForm, Commit, RollbackForm, type CommitList, type CommitRow, type Rolled } from './commit.tsx';
import { body } from './docks';
import { KEYS } from './keys';
import { byId } from './model';
import { openDoc } from './open';
import { repaint, repaintAll } from './repaint';
import { keep, state } from './state';
import { act, project } from './storage';

/* What a person ticked in or out of the next commit, by item and file. A file nobody ticked is in where it is a change
   of the active changelist, and out where it is of another one or is not tracked by git; what was ticked stays so
   until it is ticked again or the file is no longer changed. */
const chosen = new Map<string, boolean>();
const key = (itemId: string, file: string): string => itemId + '/' + file;
/* whether the next commit replaces the last one, and the message that was typed before it was asked to */
let amend = false;
let typed = '';

/* the changelists with their files, and the files git does not track below them */
function listed(): CommitList[] {
  const git = project.git;
  const known: readonly Changelist[] = git.changelists.length ? git.changelists : [{ ...CHANGES, active: true }];
  const active = known.find(list => list.active) ?? known[0];
  const lists: CommitList[] = known.map(list => ({
    id: list.id,
    name: list.name,
    active: list === active,
    unversioned: false,
    /* a file that names a changelist that is not there is in the active one */
    groups: git.changes.flatMap(change => {
      const files = change.files.filter(
        file => (known.some(one => one.id === file.changelist) ? file.changelist : active.id) === list.id,
      );
      return files.length ? [{ item: change.item, files }] : [];
    }),
  }));
  if (git.unversioned.length)
    lists.push({ id: '', name: 'Unversioned Files', active: false, unversioned: true, groups: git.unversioned });
  return lists;
}
const ticked = (list: CommitList, itemId: string, file: string): boolean =>
  chosen.get(key(itemId, file)) ?? (list.active && !list.unversioned);
/* the files of a row: of a changelist, of an item in it, or the one file */
function filesOf(lists: readonly CommitList[], row: CommitRow): Rolled[] {
  const list = lists[row.list];
  const groups = row.group === undefined ? list.groups : [list.groups[row.group]];
  return groups.flatMap(group =>
    (row.file === undefined ? group.files : [group.files[row.file]]).map(file => ({
      item: group.item,
      file: file.file,
      vcs: file.vcs,
    })),
  );
}

/* shows the tool window again, and everything else that reads what git says */
function shown(): void {
  renderCommit();
  repaint('git');
  repaintAll();
  repaint('title');
}
const then = (command: Promise<Done>): void => {
  void act(command).then(done => {
    if (done) shown();
  });
};

/* "Rollback…": a dialog that lists the files and takes the changes of the ticked ones back */
export function rollback(rolled: readonly Rolled[]): void {
  if (!rolled.length) {
    toast('There are no local changes to roll back.');
    return;
  }
  dialog('Rollback Changes', h(RollbackForm, { rolled }), 'Rollback', form => {
    const picked = $$<HTMLInputElement>('input[data-i]:checked', form).map(box => rolled[Number(box.dataset.i)]);
    if (picked.length) then(project.git.rollback(picked));
  });
}
/* every changed file git tracks, for a rollback that names none */
export const everyChange = (): Rolled[] =>
  project.git.changes.flatMap(change =>
    change.files.map(file => ({ item: change.item, file: file.file, vcs: file.vcs })),
  );

function newChangelist(move: readonly FileOf[] = []): void {
  dialog('New Changelist', h(ChangelistForm, { name: '', asksActive: true }), 'Create', form => {
    const name = $<HTMLInputElement>('#cl-n', form).value;
    const active = $<HTMLInputElement>('#cl-a', form).checked;
    void act(project.git.addChangelist(name, active)).then(async done => {
      if (!done) return;
      const made = project.git.changelists.find(list => list.name.toLowerCase() === name.trim().toLowerCase());
      if (made && !made.active && move.length) await act(project.git.moveToChangelist(move, made.id));
      shown();
    });
  });
}

/* the menu of a row: what is done with its files, and for a changelist with the changelist itself */
function rowMenu(lists: readonly CommitList[], row: CommitRow, x: number, y: number): void {
  const list = lists[row.list];
  if (list.unversioned) return;
  const files = filesOf(lists, row);
  const git = project.git;
  const others = lists.filter(other => !other.unversioned && other !== list);
  const entries: MenuEntry[] = [
    {
      label: 'Rollback…',
      shortcut: KEYS.rollback,
      icon: 'rollback',
      disabled: files.length ? null : 'No local changes',
      action: () => rollback(files),
    },
    {
      label: 'Move to Another Changelist',
      disabled: files.length ? null : 'No local changes',
      submenu: [
        ...others.map(other => ({
          label: other.name,
          action: () => then(git.moveToChangelist(files, other.id)),
        })),
        others.length ? '-' : null,
        { label: 'New Changelist…', icon: 'plus', action: () => newChangelist(files) },
      ],
    },
  ];
  if (row.group === undefined)
    entries.push(
      '-',
      { label: 'New Changelist…', icon: 'plus', action: () => newChangelist() },
      {
        label: 'Rename…',
        action: () =>
          dialog('Rename Changelist', h(ChangelistForm, { name: list.name, asksActive: false }), 'Rename', form =>
            then(git.renameChangelist(list.id, $<HTMLInputElement>('#cl-n', form).value)),
          ),
      },
      {
        label: 'Set Active Changelist',
        disabled: list.active ? 'This is the active changelist' : null,
        action: () => then(git.setActiveChangelist(list.id)),
      },
      {
        label: 'Delete Changelist',
        disabled: list.active ? 'The active changelist stays: set another one active first' : null,
        action: () => then(git.removeChangelist(list.id)),
      },
    );
  menu(entries, x, y);
}

/* the first line of a message, short enough for a menu */
const firstLine = (message: string): string => {
  const line = message.split('\n')[0];
  return line.length > 60 ? line.slice(0, 59) + '…' : line;
};

export function renderCommit(): void {
  const panel = body('commit');
  const git = project.git;
  const lists = listed();
  /* what was ticked of a file that is no longer changed is forgotten */
  const here = new Set(
    lists.flatMap(list => list.groups.flatMap(group => group.files.map(file => key(group.item.id, file.file)))),
  );
  for (const one of [...chosen.keys()]) if (!here.has(one)) chosen.delete(one);
  const picked = lists.flatMap(list =>
    list.groups.flatMap(group =>
      group.files
        .filter(file => ticked(list, group.item.id, file.file))
        .map(file => ({ item: group.item, file: file.file, vcs: file.vcs, tracked: !list.unversioned })),
    ),
  );
  const message = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('#cm-msg', panel);
  const says = (text: string): void => {
    state.commitMessage = text;
    keep();
    renderCommit();
  };
  const commit = async (push: boolean): Promise<void> => {
    const field = message();
    if (!field.value.trim()) field.focus();
    if (!(await act(project.git.commit(field.value, picked, push, amend)))) return;
    state.commitMessage = '';
    amend = false;
    typed = '';
    shown();
  };
  draw(
    panel,
    h(Commit, {
      branch: git.branch,
      operation: git.operation,
      unavailable: git.unavailable,
      lists,
      ticked,
      picked: picked.length,
      message: state.commitMessage ?? git.suggestedMessage,
      amend,
      recent: git.recentMessages.length,
      on: {
        /* ticks files in or out of the commit, and shows what that leaves */
        tick: (row, on) => {
          for (const file of filesOf(lists, row)) chosen.set(key(file.item.id, file.file), on);
          state.commitMessage = message().value;
          renderCommit();
          keep();
        },
        menu: (row, x, y) => rowMenu(lists, row, x, y),
        open: itemId => {
          const item = byId(itemId);
          if (item) openDoc(item);
        },
        message: text => {
          state.commitMessage = text;
          keep();
        },
        recent: button => {
          const rect = button.getBoundingClientRect();
          menu(
            git.recentMessages.map(recent => ({ label: firstLine(recent), action: () => says(recent) })),
            rect.left,
            rect.bottom + 3,
          );
        },
        /* an amended commit starts from the message of the last one; what was typed comes back when it is not asked
           for after all */
        amend: on => {
          amend = on;
          if (on) typed = message().value;
          says(on ? git.lastMessage || typed : typed);
        },
        commit: push => void commit(push),
        /* the ticked files git tracks, or every changed file where none is ticked */
        rollback: () => {
          const tracked = picked.filter(file => file.tracked);
          rollback(tracked.length ? tracked : everyChange());
        },
        newList: () => newChangelist(),
      },
    }),
  );
}
