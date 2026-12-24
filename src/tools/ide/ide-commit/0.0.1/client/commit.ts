/* The Commit tool window, and "Commit" and "Rollback" wherever they are asked for. Its tab "Shelf" is drawn by
   shelf.ts. */
import { Fragment, h } from 'preact';
import {
  $,
  $$,
  $maybe,
  clamp,
  draw,
  follow,
  type MenuEntry,
  type Changelist,
  type Done,
  type FileOf,
  type Item,
  KEYS,
  type Vcs,
} from '../../../../../core/client/common/tool/kit';
import {
  dialog,
  menu,
  toast,
  body,
  show,
  askPush,
  showHistory,
  asText,
  byId,
  fileUnder,
  storedAsFiles,
  openDoc,
  annotate,
  diffLocal,
  askConflicts,
  own,
  state,
  act,
  project,
} from '../../../ide-git/0.0.1/client/public';
import { CHANGES } from '../../../../../core/storage/changes';
import { ChangelistForm, Commit, CommitTabs, DeleteNew, MoveForm, RollbackForm } from './commit.tsx';
import {
  byRepository,
  fileKey,
  type CommitLine,
  type CommitList,
  type CommitRow,
  type CommitTab,
} from './commit-shared';
import { askShelve, shelfView, shelveSilently } from './shelf';
import { present } from '../../../../../core/platform/present';

/* what this module keeps for itself and draws from; the part that draws it reads it */
const mine = own();

/* What a person ticked in or out of the next commit, by item and file. Nothing is in until it is ticked, by its box or
   by asking for "Commit"; what was ticked stays so until it is ticked again or the file is no longer changed. */
const chosen = new Map<string, boolean>();

/* the changelists and items that do not show what is under them, and the row that is selected, each by its key */
const closed = new Set<string>();

let selected = '';

/* how high the commit message is, in pixels: as it starts, and as the bar over it was dragged to */
const MESSAGE_HEIGHT = 64;

let messageHeight = MESSAGE_HEIGHT;

/* the tab that shows, of the two there are once something is shelved */
let tab: CommitTab = 'commit';

/* whether the next commit replaces the last one, and the message that was typed before it was asked to */
let amend = false;

let typed = '';

/* The changelists with their files, and the files git does not track below them: those of the project's own repository,
   and then those of each repository a link reads as it is checked out, since each is committed by itself. Where there
   is more than one, each says its repository, which is the row they are under. */
function listed(): CommitList[] {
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
  const active = known.find(list => list.active) ?? known[0];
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

const ticked = (itemId: string, file: string): boolean => chosen.get(fileKey(itemId, file)) ?? false;

/* the rows that show: where there is more than one repository, each repository and under it, where it is open, its
   changelists; a changelist, the items under it where it is open, and the files of an item that is */
function shownOf(lists: readonly CommitList[]): CommitLine[] {
  const lines: CommitLine[] = [];
  for (const part of byRepository(lists)) {
    const under = part.repository !== undefined;
    if (under) {
      const key = 'r:' + part.root;
      const open = !closed.has(key);
      const first = part.lists[0];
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
          ticks: [inGroup[f]],
        }),
      );
    }
  });
}

/* the files of a row: of a repository, of a changelist, of an item in it, or the one file */
function filesOf(lists: readonly CommitList[], row: CommitRow): Rolled[] {
  const list = lists[row.list];
  if (row.repository) {
    return lists.flatMap((one, l) => (one.root === list.root ? filesOf(lists, { list: l }) : []));
  }
  const groups = row.group === undefined ? list.groups : [list.groups[row.group]];
  return groups.flatMap(group =>
    (row.file === undefined ? group.files : [group.files[row.file]]).map(file => ({
      item: group.item,
      file: file.file,
      vcs: file.vcs,
    })),
  );
}

/* the files of a repository that git tracks: one it does not track has no change to take back */
const trackedOf = (lists: readonly CommitList[], root: string): Rolled[] =>
  lists.flatMap((one, l) => (one.root === root && !one.unversioned ? filesOf(lists, { list: l }) : []));

/* shows the tool window again, and everything else that reads what git says */
function shown(): void {
  mine.changed();
}

const then = (command: Promise<Done>): void => {
  void act(command).then(done => {
    if (done) {
      shown();
    }
  });
};

/* asks git again what is changed */
const refresh = (): void => void project.git.load().then(shown);

/* "Commit": the tool window with the files that were asked for ticked, or those of the active changelist where none
   was, and the message ready to be typed */
export function askCommit(asked?: readonly FileOf[]): void {
  const lists = listed();
  const files = asked ?? lists.flatMap((list, l) => (list.active ? filesOf(lists, { list: l }) : []));
  for (const file of files) {
    chosen.set(fileKey(file.item.id, file.file), true);
  }
  tab = 'commit';
  show('commit');
  mine.changed();
  $maybe<HTMLTextAreaElement>('#cm-msg', body('commit'))?.focus();
}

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
        then(project.git.rollback(picked, $<HTMLInputElement>('#rb-del', form).checked));
      }
    },
    'Close',
  );
}

/* every changed file git tracks */
const everyChange = (): Rolled[] =>
  project.git.changes.flatMap(change =>
    change.files.map(file => ({ item: change.item, file: file.file, vcs: file.vcs })),
  );

/* "Rollback" by its key or from the toolbar: of the row that is selected while the tool window has the keyboard, and
   of every change otherwise */
export function rollbackSelected(): void {
  const lists = listed();
  const line = body('commit').contains(document.activeElement)
    ? shownOf(lists).find(one => one.key === selected && (one.repository || !one.list.unversioned))
    : undefined;
  rollback(line ? (line.repository ? trackedOf(lists, line.list.root) : filesOf(lists, line.row)) : everyChange());
}

/* whether the files of a row are all new: added to git and never committed, or not tracked by it at all. Only such
   files are deleted from the Commit part, since no commit keeps them and nothing else would. */
const allNew = (list: CommitList, files: readonly Rolled[]): boolean =>
  files.length > 0 && (list.unversioned || files.every(file => file.vcs === 'A'));

/* "Delete": new files are deleted from disk, once it is confirmed; git forgets an added one first */
function deleteNew(files: readonly Rolled[]): void {
  dialog(
    files.length === 1 ? 'Delete File' : 'Delete Files',
    h(DeleteNew, { files: files.map(one => one.file) }),
    'Delete',
    () => {
      then(project.git.rollback(files, true));
    },
  );
}

/* the changelist of a name, as it is listed */
const named = (name: string): CommitList | undefined =>
  listed().find(list => !list.unversioned && !list.root && list.name.toLowerCase() === name.trim().toLowerCase());

function newChangelist(): void {
  dialog('New Changelist', h(ChangelistForm, { name: '', asksActive: true }), 'OK', form => {
    then(
      project.git.addChangelist($<HTMLInputElement>('#cl-n', form).value, $<HTMLInputElement>('#cl-a', form).checked),
    );
  });
}

function editChangelist(list: CommitList): void {
  dialog('Edit Changelist', h(ChangelistForm, { name: list.name, asksActive: false }), 'OK', form => {
    then(project.git.renameChangelist(list.id, $<HTMLInputElement>('#cl-n', form).value));
  });
}

/* "Move to Another Changelist": to one that is there, or to a new one of the name that is typed */
function moveToAnother(from: CommitList, files: readonly FileOf[]): void {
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

/* "Show Diff": what is checked out beside the file of a row as it is on disk, in a tab of the document area. A file
   in conflict has no such difference: what becomes of it is asked. */
function showDiff(line: CommitLine | undefined): void {
  const of = line && fileIn(line);
  if (of && present(line.file, 'line.file').vcs === 'C') {
    askConflicts();
  } else if (of) {
    diffLocal(of.file, of.name, present(line.file, 'line.file').was);
  }
}

/* the file of a row as git is asked for it, and what it is called */
const fileIn = (line: CommitLine): { file: FileOf; name: string } | undefined =>
  line.group && line.file
    ? {
        file: { item: line.group.item, file: line.file.file },
        name: line.file.file.slice(line.file.file.lastIndexOf('/') + 1),
      }
    : undefined;

/* what the file of a row opens as in the editor, where it opens there as a text: the item itself, or a file in the
   folder of an item that is kept as one */
function textOf(line: CommitLine): Item | undefined {
  if (!line.group || !line.file) {
    return undefined;
  }
  const item = byId(line.group.item.id);
  if (!item) {
    return undefined;
  }
  const within = item.children || storedAsFiles(item);
  const opens = !within ? item : line.file.file.includes('/') ? undefined : fileUnder(item, line.file.file);
  return opens && asText(opens) ? opens : undefined;
}

/* "Annotate with Git Blame": the file of a row in the editor, each line with the commit that last changed it */
function annotateFile(line: CommitLine): void {
  const opens = textOf(line);
  if (!opens) {
    return;
  }
  openDoc(opens, 'editor');
  annotate(opens);
}

/* "Jump to Source": the item a row is of, in the document area */
function jump(line: CommitLine): void {
  const item = line.group && byId(line.group.item.id);
  if (item) {
    openDoc(item);
  }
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
        then(git.add(files));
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
          then(git.setActiveChangelist(list.id));
        },
      },
      {
        label: 'Delete Changelist',
        disabled: list.active ? 'The active changelist stays: set another one active first' : null,
        action: () => {
          then(git.removeChangelist(list.id));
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

/* the first line of a message, short enough for a menu */
const firstLine = (message: string): string => {
  const line = message.split('\n')[0];
  return line.length > 60 ? line.slice(0, 59) + '…' : line;
};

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
  for (const one of [...chosen.keys()]) {
    if (!here.has(one)) {
      chosen.delete(one);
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
      chosen.set(fileKey(file.item.id, file.file), on);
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
    if (!closed.delete(line.key)) {
      closed.add(line.key);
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
            closed.clear();
            if (!open) {
              for (const line of shownOf(lists)) {
                if (!line.file) {
                  closed.add(line.key);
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

/* a file whose changes can be taken back: the item it is of, its path in that item's folder, and what git says of it */
export interface Rolled {
  readonly item: Item;
  readonly file: string;
  readonly vcs: Vcs;
}
