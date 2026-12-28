/* Draws the Commit window: its lists, its menus and its message. */
import {
  MESSAGE_HEIGHT,
  type Rolled,
  allNew,
  carryOut,
  chooses,
  everyChosen,
  choosesAsBefore,
  closesRow,
  deleteNew,
  editChangelist,
  everyChange,
  filesOf,
  listed,
  mine,
  moveToAnother,
  newChangelist,
  opensEveryRow,
  opensRow,
  refresh,
  rollback,
  shown,
  shownOf,
  ticked,
  trackedOf,
} from './commit';
import { type CommitLine, type CommitList, type CommitRow, type CommitTab, fileKey } from './commit-shared';
import {
  $,
  $maybe,
  type FileOf,
  KEYS,
  type MenuEntry,
  clamp,
  draw,
  follow,
} from '../../../../../core/client/common/tool/kit';
import {
  act,
  askConflicts,
  askPush,
  body,
  menu,
  project,
  show,
  showHistory,
  state,
} from '../../../ide-git/0.0.1/client/public';
import { askShelve, shelfView, shelveSilently } from './shelf';
import { annotateFile, fileIn, firstLine, jump, showDiff, textOf } from './text-of';
import { present } from '../../../../../core/platform/present';
import { Fragment, h } from 'preact';
import { Commit, CommitTabs } from './commit-window.tsx';

let selected = '';

let messageHeight = MESSAGE_HEIGHT;

/* the tab that shows, of the two there are once something is shelved */
let tab: CommitTab = 'commit';

/* whether the next commit replaces the last one, and the message that was typed before it was asked to */
let amend = false;

let typed = '';

/* "Commit": the tool window with the files that were asked for ticked, or those of the active changelist where none
   was, and the message ready to be typed */
export function askCommit(asked?: readonly FileOf[]): void {
  const lists = listed();
  const files = asked ?? lists.flatMap((list, l) => (list.active ? filesOf(lists, { list: l }) : []));
  for (const file of files) {
    chooses(fileKey(file.item.id, file.file), true);
  }
  tab = 'commit';
  show('commit');
  mine.changed();
  $maybe<HTMLTextAreaElement>('#cm-msg', body('commit'))?.focus();
}

/* "Rollback" by its key or from the toolbar: of the row that is selected while the tool window has the keyboard, and
   of every change otherwise */
export function rollbackSelected(): void {
  const lists = listed();
  const line = body('commit').contains(document.activeElement)
    ? shownOf(lists).find(one => one.key === selected && (one.repository || !one.list.unversioned))
    : undefined;
  rollback(line ? (line.repository ? trackedOf(lists, line.list.root) : filesOf(lists, line.row)) : everyChange());
}

/* the menu of a row: what is done with its files, and with the changelist it is in */
function rowMenu(lists: readonly CommitList[], line: CommitLine, x: number, y: number): void {
  menu(rowEntries(lists, line), x, y);
}
function rowEntries(lists: readonly CommitList[], line: CommitLine): MenuEntry[] {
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
function repositoryEntries(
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

/* Draws the Commit window: its changes and changelists, and the shelf once something is shelved. */
export function renderCommit(): void {
  mine.read();
  const panel = body('commit');
  const git = project.git;
  /* the tabs are there once something is shelved, and the Shelf tab for as long as something is */
  if (!git.shelf.length) {
    tab = 'commit';
  }
  const tabs = git.shelf.length
    ? h(CommitTabs, {
        tab,
        pick: to => {
          tab = to;
          mine.changed();
        },
      })
    : null;
  if (tab === 'shelf') {
    draw(panel, h(Fragment, null, tabs, shelfView()));
    return;
  }
  const lists = listed();
  /* what was ticked of a file that is no longer changed is forgotten */
  const here = new Set(
    lists.flatMap(list => list.groups.flatMap(group => group.files.map(file => fileKey(group.item.id, file.file)))),
  );
  for (const one of everyChosen()) {
    if (!here.has(one)) {
      choosesAsBefore(one);
    }
  }
  const picked = lists.flatMap(list =>
    list.groups.flatMap(group =>
      group.files
        .filter(file => ticked(group.item.id, file.file))
        .map(file => ({ item: group.item, file: file.file, vcs: file.vcs })),
    ),
  );
  /* what the last commit of a repository says */
  const lastOf = (root: string | undefined): string =>
    git.linked.find(one => one.id === root)?.lastMessage ?? git.lastMessage;
  const lines = shownOf(lists);
  const lineOf = (row: CommitRow): CommitLine =>
    present(
      lines.find(
        line =>
          line.row.list === row.list &&
          !line.row.repository === !row.repository &&
          line.row.group === row.group &&
          line.row.file === row.file,
      ),
      'lines.find(line => line.row.list === row.list && line.row...',
    );
  const message = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('#cm-msg', panel);
  const says = (text: string): void => {
    state.commitMessage = text;
    mine.changed();
  };
  /* the repositories that are committed in: those of the files that are ticked */
  const roots = [...new Set(picked.map(file => git.rootOf(file)))];
  const commit = async (push: boolean): Promise<void> => {
    const field = message();
    if (!field.value.trim()) {
      field.focus();
    }
    if (!(await act(project.git.commit(field.value, picked, false, amend)))) {
      return;
    }
    state.commitMessage = '';
    amend = false;
    typed = '';
    shown();
    /* "Commit and Push": the commit is made, and what goes out shows before it goes; of more than one repository the
       first is shown */
    if (push) {
      askPush(roots[0]);
    }
  };
  /* ticks files in or out of the commit, and shows what that leaves */
  const tick = (row: CommitRow, on: boolean): void => {
    for (const file of filesOf(lists, row)) {
      chooses(fileKey(file.item.id, file.file), on);
    }
    state.commitMessage = message().value;
    mine.changed();
  };
  /* what is typed stays as it is over a row that is selected, opened or closed */
  const again = (): void => {
    state.commitMessage = message().value;
    mine.changed();
  };
  const select = (line: CommitLine | undefined): void => {
    if (!line) {
      return;
    }
    selected = line.key;
    again();
    $maybe('.sel', panel)?.scrollIntoView({ block: 'nearest' });
  };
  const toggle = (line: CommitLine): void => {
    if (line.file) {
      return;
    }
    if (!opensRow(line.key)) {
      closesRow(line.key);
    }
    again();
  };
  /* "Shelve Silently": the files of the row that is selected, or of the active changelist where none is, under the
     name of their changelist */
  const shelve = (): void => {
    const line = lines.find(one => one.key === selected) ?? lines.find(one => one.list.active && !one.group);
    if (!line) {
      return;
    }
    const name =
      line.list.unversioned || line.repository ? (lists.find(one => one.active)?.name ?? '') : line.list.name;
    shelveSilently(filesOf(lists, line.row), name);
  };
  draw(
    panel,
    h(
      Fragment,
      null,
      tabs,
      h(Commit, {
        branch: git.branch,
        operation: git.operation,
        conflicts: git.conflicts.length,
        unavailable: git.unavailable,
        lines,
        selected,
        picked: picked.length,
        message: state.commitMessage ?? git.suggestedMessage,
        amend,
        recent: git.recentMessages.length,
        box: messageHeight,
        on: {
          select: row => {
            select(lineOf(row));
          },
          toggle: row => {
            toggle(lineOf(row));
          },
          tick,
          menu: (row, x, y) => {
            select(lineOf(row));
            rowMenu(lists, lineOf(row), x, y);
          },
          /* a double click opens or closes a changelist, jumps to the source of an item, and shows the difference of
             a file */
          act: row => {
            row.group === undefined
              ? toggle(lineOf(row))
              : row.file === undefined
                ? jump(lineOf(row))
                : showDiff(lineOf(row));
          },
          /* The keys of a row's menu do what the menu does, and Shelve Silently what the button does; the arrows go
             from row to row and open and close one, and the space bar ticks the selected row. A key that is pressed in
             a tick box is that box's own. */
          keys: {
            commands: () => {
              const line = lines.find(one => one.key === selected);
              if (!line) {
                return [];
              }
              return [
                ...rowEntries(lists, line),
                {
                  label: 'Shelve Silently',
                  shortcut: KEYS.shelveSilently,
                  disabled: line.ticks.length ? null : 'Nothing is ticked',
                  action: shelve,
                },
              ];
            },
            keys: event => {
              if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
                return false;
              }
              const at = lines.findIndex(line => line.key === selected);
              const line: CommitLine | undefined = lines[at];
              if (event.key === 'ArrowDown') {
                select(lines[Math.min(at + 1, lines.length - 1)]);
              } else if (event.key === 'ArrowUp') {
                select(lines[Math.max(at - 1, 0)]);
              } else if (!line) {
                return false;
              } else if (event.key === (line.open ? 'ArrowLeft' : 'ArrowRight') && !line.file) {
                toggle(line);
              } else if (event.key === ' ' && !(event.target instanceof HTMLInputElement) && line.ticks.length) {
                tick(line.row, !line.ticks.every(Boolean));
              } else {
                return false;
              }
              return true;
            },
          },
          message: text => {
            state.commitMessage = text;
          },
          /* the bar is followed until it is let go: dragged up the message grows and the changes have less room, down
             to a few rows of them */
          resize: event => {
            const bar = event.currentTarget as HTMLElement;
            const box = bar.nextElementSibling as HTMLElement;
            const [from, most] = [
              messageHeight,
              messageHeight + present(bar.previousElementSibling, 'bar.previousElementSibling').clientHeight - 60,
            ];
            follow(event, bar, {
              move: (_dx, dy) => {
                messageHeight = clamp(from - dy, MESSAGE_HEIGHT, Math.max(MESSAGE_HEIGHT, most));
                box.style.setProperty('--cm-msg', messageHeight + 'px');
              },
            });
          },
          recent: button => {
            const rect = button.getBoundingClientRect();
            menu(
              git.recentMessages.map(recent => ({
                label: firstLine(recent),
                action: () => {
                  says(recent);
                },
              })),
              rect.left,
              rect.bottom + 3,
            );
          },
          /* an amended commit starts from the message of the last one; what was typed comes back when it is not asked
           for after all */
          amend: on => {
            amend = on;
            if (on) {
              typed = message().value;
            }
            says(on ? lastOf(roots[0]) || typed : typed);
          },
          commit: push => void commit(push),
          rollback: rollbackSelected,
          diff: () => {
            showDiff(lines.find(line => line.key === selected));
          },
          resolve: askConflicts,
          shelve,
          refresh,
          unfold: open => {
            opensEveryRow();
            if (!open) {
              for (const line of shownOf(lists)) {
                if (!line.file) {
                  closesRow(line.key);
                }
              }
            }
            again();
          },
        },
      }),
    ),
  );
}
