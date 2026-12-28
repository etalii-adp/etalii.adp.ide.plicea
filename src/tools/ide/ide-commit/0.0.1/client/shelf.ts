/* The Shelf tab of the Commit tool window, and "Shelve Changes" and "Unshelve" wherever they are asked for. */
import { h, type ComponentChild } from 'preact';
import { $, $$ } from '../../../../../core/client/common/tool/kit';
import { dialog, menu } from '../../../ide-git/0.0.1/client/public';
import type { Changelist, Done, FileOf, Shelved } from '../../../../../core/client/common/tool/kit';
import { CHANGES } from '../../../../../core/storage/changes';
import { agoOf } from '../../../../../core/storage/text';
import { ShelveForm } from './commit.tsx';
import { fileKey, type CommitList } from './commit-shared';
import { KEYS, type MenuEntry } from '../../../../../core/client/common/tool/kit';
import { own } from '../../../ide-git/0.0.1/client/public';
import { DeleteShelved, Shelf, UnshelveForm } from './shelf.tsx';
import type { ShelfLine } from './shelf-shared';
import { act, project } from '../../../ide-git/0.0.1/client/public';
import { nth } from '../../../../../core/platform/present';

/* the rows that show what is under them, and the row that is selected, each by its key: a shelved change is closed
   until it is opened, as "Recently Deleted" is */
const opened = new Set<string>();
let selected = '';
/* the row that is selected and what is open: the part that draws the shelf reads it */
const mine = own();
const DELETED = 'deleted';
const keyOf = (one: Shelved): string => 's:' + one.id;

/* what was asked is carried out; what shows the shelf or what git says is drawn again as git's store tells it, whether
   what was asked was done or refused */
const then = (command: Promise<Done>): void => void act(command);

/* "Shelve Changes": a dialog with every change, of which the ones that were asked for are ticked, and the name the
   ticked ones are set aside under */
export function askShelve(lists: readonly CommitList[], asked: readonly FileOf[], name: string): void {
  const every = lists.flatMap(list =>
    list.groups.flatMap(group => group.files.map(file => ({ item: group.item, file: file.file }))),
  );
  dialog(
    'Shelve Changes',
    h(ShelveForm, { lists, asked: new Set(asked.map(one => fileKey(one.item.id, one.file))), name }),
    'Shelve Changes',
    form => {
      const keys = new Set($$<HTMLInputElement>('input[data-k]:checked', form).map(box => box.dataset.k));
      then(
        project.git.shelve(
          every.filter(one => keys.has(fileKey(one.item.id, one.file))),
          $<HTMLInputElement>('#sh-n', form).value,
        ),
      );
    },
  );
}
/* "Shelve Silently": the files that are named are set aside under a name, and nothing is asked */
export const shelveSilently = (files: readonly FileOf[], name: string): void => {
  then(project.git.shelve(files, name));
};

/* the changelists as they are listed, and the one of a name */
const lists = (): readonly Changelist[] =>
  project.git.changelists.length ? project.git.changelists : [{ ...CHANGES, active: true }];
const listNamed = (name: string): Changelist | undefined =>
  lists().find(list => list.name.toLowerCase() === name.trim().toLowerCase());
/* "Unshelve": asks the changelist the changes go to, one that is there or a new one of the name that is typed, and
   whether what came back is taken off the shelf. paths names the files; all of them where it names none. */
function askUnshelve(one: Shelved, paths: readonly string[]): void {
  const known = lists();
  const first = known.find(list => list.name === one.name) ?? known.find(list => list.active) ?? nth(known, 0);
  dialog(
    'Unshelve Changes',
    h(UnshelveForm, { names: known.map(list => list.name), name: first.name }),
    'Unshelve Changes',
    form => {
      const name = $<HTMLInputElement>('#us-n', form).value;
      const active = $<HTMLInputElement>('#us-a', form).checked;
      const remove = $<HTMLInputElement>('#us-rm', form).checked;
      const git = project.git;
      void (async () => {
        const there = listNamed(name);
        if (!there && !(await act(git.addChangelist(name, active)))) {
          return;
        }
        if (there && active && !there.active && !(await act(git.setActiveChangelist(there.id)))) {
          return;
        }
        const to = listNamed(name);
        if (to) {
          await act(git.unshelve(one.id, paths, to.id, remove));
        }
      })();
    },
  );
}
/* "Unshelve Silently": into the active changelist, and off the shelf, without asking */
const silently = (one: Shelved, paths: readonly string[]): void => {
  then(project.git.unshelve(one.id, paths, '', true));
};
/* "Delete": a shelved change is listed as deleted from then on, and one that is listed so is deleted for good, which
   is asked first */
function remove(one: Shelved): void {
  if (!one.deleted) {
    then(project.git.dropShelved(one.id));
  } else {
    dialog('Delete Shelved Changes', h(DeleteShelved, { name: one.name }), 'Delete', () => {
      then(project.git.dropShelved(one.id));
    });
  }
}

/* the rows that show: each shelved change with its files where it is open, and under "Recently Deleted" the ones
   that were unshelved or deleted */
function linesOf(shelf: readonly Shelved[]): ShelfLine[] {
  const lines: ShelfLine[] = [];
  const add = (one: Shelved, under: boolean): void => {
    const open = opened.has(keyOf(one));
    lines.push({ key: keyOf(one), shelved: one, open, under });
    if (open) {
      for (const file of one.files) {
        lines.push({ key: `f:${one.id}:${file.path}`, shelved: one, file, open: false, under });
      }
    }
  };
  for (const one of shelf) {
    if (!one.deleted) {
      add(one, false);
    }
  }
  const deleted = shelf.filter(one => one.deleted);
  if (deleted.length) {
    const open = opened.has(DELETED);
    lines.push({ key: DELETED, open, under: false });
    if (open) {
      for (const one of deleted) {
        add(one, true);
      }
    }
  }
  return lines;
}
/* the files a row names of its shelved change: the one file, or none, which is all of them */
const pathsOf = (line: ShelfLine): string[] => (line.file ? [line.file.path] : []);

/* the menu of a row of a shelved change, or of one of its files */
function entriesOf(line: ShelfLine): MenuEntry[] {
  const one = line.shelved;
  if (!one) {
    return [];
  }
  return [
    {
      label: 'Unshelve',
      shortcut: KEYS.unshelve,
      icon: 'unshelve',
      action: () => {
        askUnshelve(one, pathsOf(line));
      },
    },
    {
      label: 'Unshelve Silently',
      shortcut: KEYS.unshelveSilently,
      action: () => {
        silently(one, pathsOf(line));
      },
    },
    !line.file &&
      one.deleted && {
        label: 'Restore',
        action: () => {
          then(project.git.restoreShelved(one.id));
        },
      },
    !line.file && '-',
    !line.file && {
      label: 'Delete',
      shortcut: KEYS.remove,
      action: () => {
        remove(one);
      },
    },
  ];
}

/* the Shelf tab as it is now */
export function shelfView(): ComponentChild {
  mine.read();
  const shelf = project.git.shelf;
  const lines = linesOf(shelf);
  const now = new Date();
  const again = mine.changed;
  const select = (line: ShelfLine | undefined): void => {
    if (!line) {
      return;
    }
    selected = line.key;
    again();
  };
  const toggle = (line: ShelfLine): void => {
    if (line.file) {
      return;
    }
    if (!opened.delete(line.key)) {
      opened.add(line.key);
    }
    again();
  };
  return h(Shelf, {
    lines,
    selected,
    when: at => agoOf(at, now),
    on: {
      select,
      toggle,
      menu: (line, x, y) => {
        select(line);
        const entries = entriesOf(line);
        if (entries.length) {
          menu(entries, x, y);
        }
      },
      act: toggle,
      /* the keys of a row's menu do what the menu does, and the arrows go from row to row and open and close one */
      keys: {
        commands: () => {
          const line = lines.find(one => one.key === selected);
          return line ? entriesOf(line) : [];
        },
        keys: event => {
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
            return false;
          }
          const at = lines.findIndex(line => line.key === selected);
          const line: ShelfLine | undefined = lines[at];
          if (event.key === 'ArrowDown') {
            select(lines[Math.min(at + 1, lines.length - 1)]);
          } else if (event.key === 'ArrowUp') {
            select(lines[Math.max(at - 1, 0)]);
          } else if (line && event.key === (line.open ? 'ArrowLeft' : 'ArrowRight') && !line.file) {
            toggle(line);
          } else {
            return false;
          }
          return true;
        },
      },
      silently: () => {
        const line = lines.find(one => one.key === selected);
        if (line?.shelved) {
          silently(line.shelved, pathsOf(line));
        }
      },
      unfold: open => {
        opened.clear();
        if (open) {
          for (const key of [DELETED, ...shelf.map(keyOf)]) {
            opened.add(key);
          }
        }
        again();
      },
    },
  });
}
