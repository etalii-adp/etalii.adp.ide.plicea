/* What the parts of the Commit window share. */
import { type CommitLine, type CommitList, type CommitTab, fileKey } from '../commit-shared';
import {
  MESSAGE_HEIGHT,
  type Rolled,
  allNew,
  carryOut,
  chooses,
  deleteNew,
  editChangelist,
  everyChange,
  filesOf,
  listed,
  mine,
  moveToAnother,
  newChangelist,
  refresh,
  rollback,
  shownOf,
  trackedOf,
} from '../commit';
import { $maybe, type FileOf, KEYS, type MenuEntry } from '../../../../../../core/client/portal/tool/kit';
import { body, menu, project, show, showHistory } from '../../../../ide-git/0.0.1/client/public';
import { askShelve } from '../shelf';
import { annotateFile, fileIn, jump, showDiff, textOf } from '../text-of';
import { present } from '../../../../../../core/platform/present';

export interface CommitWindowState {
  selected: string;
  messageHeight: number;
  /* the tab that shows, of the two there are once something is shelved */
  tab: CommitTab;
  /* whether the next commit replaces the last one, and the message that was typed before it was asked to */
  amend: boolean;
  typed: string;
}

/* What the Commit window shows, kept while other windows are looked at. */
export const commitWindow: CommitWindowState = {
  selected: '',
  messageHeight: MESSAGE_HEIGHT,
  tab: 'commit',
  amend: false,
  typed: '',
};

/* "Commit": the tool window with the files that were asked for ticked, or those of the active changelist where none
   was, and the message ready to be typed */
export function askCommit(asked?: readonly FileOf[]): void {
  const lists = listed();
  const files = asked ?? lists.flatMap((list, l) => (list.active ? filesOf(lists, { list: l }) : []));
  for (const file of files) {
    chooses(fileKey(file.item.id, file.file), true);
  }
  commitWindow.tab = 'commit';
  show('commit');
  mine.changed();
  $maybe<HTMLTextAreaElement>('#cm-msg', body('commit'))?.focus();
}

/* "Rollback" by its key or from the toolbar: of the row that is selected while the tool window has the keyboard, and
   of every change otherwise */
export function rollbackSelected(): void {
  const lists = listed();
  const line = body('commit').contains(document.activeElement)
    ? shownOf(lists).find(one => one.key === commitWindow.selected && (one.repository || !one.list.unversioned))
    : undefined;
  rollback(line ? (line.repository ? trackedOf(lists, line.list.root) : filesOf(lists, line.row)) : everyChange());
}

/* the menu of a row: what is done with its files, and with the changelist it is in */
export function rowMenu(lists: readonly CommitList[], line: CommitLine, x: number, y: number): void {
  menu(rowEntries(lists, line), x, y);
}

/* what can be done with a row of the changes, for its menu */
export function rowEntries(lists: readonly CommitList[], line: CommitLine): MenuEntry[] {
  const { list, row } = line;
  const files = filesOf(lists, row);
  const git = project.git;
  const none = files.length ? null : 'No local changes';
  if (line.repository) {
    return repositoryEntries(lists, list, files, none);
  }
  const entries: MenuEntry[] = [
    /* a file git does not track is added to it: it is a change of the active changelist from then on */
    list.unversioned && {
      label: 'Add to VCS',
      shortcut: KEYS.addToVcs,
      icon: 'plus',
      disabled: none,
      action: () => {
        carryOut(git.add(files));
      },
    },
    line.file && {
      label: 'Commit File',
      icon: 'commit',
      action: () => {
        askCommit(files);
      },
    },
    !list.unversioned && {
      label: 'Rollback',
      shortcut: KEYS.rollback,
      icon: 'rollback',
      disabled: none,
      action: () => {
        rollback(files);
      },
    },
    !list.unversioned && {
      label: 'Move to Another Changelist',
      shortcut: KEYS.moveToChangelist,
      disabled: none,
      action: () => {
        moveToAnother(list, files);
      },
    },
    {
      label: 'Shelve Changes',
      icon: 'shelve',
      disabled: none,
      action: () => {
        askShelve(
          lists.filter(one => one.groups.length),
          files,
          list.unversioned ? (lists.find(one => one.active)?.name ?? '') : list.name,
        );
      },
    },
    line.file && {
      label: 'Show Diff',
      shortcut: KEYS.diff,
      icon: 'diff',
      action: () => {
        showDiff(line);
      },
    },
    line.group && {
      label: 'Jump to Source',
      shortcut: KEYS.source,
      action: () => {
        jump(line);
      },
    },
    /* a new file, or the new files of an item, are deleted from disk: an item or changelist of other changes is not */
    line.group &&
      allNew(list, files) && {
        label: 'Delete',
        shortcut: KEYS.remove,
        icon: 'trash',
        action: () => {
          deleteNew(files);
        },
      },
  ];
  const of = fileIn(line);
  if (of) {
    /* a file no commit has yet has no history, and no line a commit changed */
    const fresh =
      list.unversioned || present(line.file, 'line.file').vcs === 'A' ? 'This file is not committed yet' : null;
    entries.push('-', {
      label: 'Git',
      icon: 'branch',
      submenu: [
        {
          label: 'Show History',
          icon: 'clock',
          disabled: fresh,
          action: () => {
            showHistory(of.file, of.name);
          },
        },
        {
          label: 'Annotate with Git Blame',
          disabled: fresh ?? (textOf(line) ? null : 'This file does not open as text'),
          action: () => {
            annotateFile(line);
          },
        },
      ],
    });
  }
  if (!list.unversioned) {
    entries.push(
      '-',
      { label: 'New Changelist', icon: 'plus', action: newChangelist },
      {
        label: 'Edit Changelist',
        shortcut: KEYS.rename,
        action: () => {
          editChangelist(list);
        },
      },
    );
  }
  if (!list.unversioned && !line.group) {
    entries.push(
      {
        label: 'Set Active Changelist',
        disabled: list.active ? 'This is the active changelist' : null,
        action: () => {
          carryOut(git.setActiveChangelist(list.id));
        },
      },
      {
        label: 'Delete Changelist',
        disabled: list.active ? 'The active changelist stays: set another one active first' : null,
        action: () => {
          carryOut(git.removeChangelist(list.id));
        },
      },
    );
  }
  entries.push(line.group || !list.unversioned ? '-' : null, { label: 'Refresh', icon: 'fetch', action: refresh });
  return entries;
}

/* the menu of a repository: what is done with every change of it. A file git does not track has no change to take
   back, so a rollback is of the others. */
export function repositoryEntries(
  lists: readonly CommitList[],
  first: CommitList,
  files: readonly Rolled[],
  none: string | null,
): MenuEntry[] {
  const tracked = trackedOf(lists, first.root);
  return [
    {
      label: 'Commit',
      icon: 'commit',
      disabled: none,
      action: () => {
        askCommit(files);
      },
    },
    {
      label: 'Rollback',
      shortcut: KEYS.rollback,
      icon: 'rollback',
      disabled: tracked.length ? null : 'No local changes',
      action: () => {
        rollback(tracked);
      },
    },
    {
      label: 'Shelve Changes',
      icon: 'shelve',
      disabled: none,
      action: () => {
        askShelve(
          lists.filter(one => one.groups.length),
          files,
          lists.find(one => one.active)?.name ?? '',
        );
      },
    },
    '-',
    { label: 'Refresh', icon: 'fetch', action: refresh },
  ];
}
