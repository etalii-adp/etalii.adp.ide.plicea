/* Conflicts, as a JetBrains IDE has them (FR-026, FR-035). "Conflicts" lists the files git has in conflict: each is
   resolved as one side has it, or merged. "Merge" is a tab of the document area with three panes: yours on the left,
   the result in the middle, theirs on the right; every change is taken from a side or left out, the result is typed
   in, and "Apply" writes it and has git know the file as resolved. What the repository is in the middle of is
   continued or aborted from the menu "Git". */
import type * as three from '../../../../../git/diff/three-way';
import { act, onConflicts, openedProject } from '../../storage';
import type { Conflict, FileOf, Item } from '../../../../../storage';
import { type MenuEntry, dialog, toast } from '../../../dialogs/popups';
import { type ComponentChild, h } from 'preact';
import { plural } from '../../../../../storage/text';
import { drop, raise, redraw } from '../../../dom';
import type { ConflictRow, MergeSide } from './merge-shared';
import { crumbsOf, tabItem } from '../../model/shown-items';
import { Conflicts } from './merge.tsx';
import { state } from '../../state';
import { openDoc } from '../../open';
import { nth } from '../../../../../platform/present';

/* what the repository is in the middle of, as a command names it */
const NAMES: Record<string, string> = {
  Merging: 'Merge',
  Rebasing: 'Rebase',
  'Cherry-picking': 'Cherry-Pick',
  Reverting: 'Revert',
};
const going = (): string => NAMES[openedProject().git.operation] ?? '';
const keyOf = (file: FileOf): string => file.item.id + '/' + file.file;
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/* "Continue Merge" and the like: what the repository is in the middle of goes on. Where it stops again at a conflict,
   "Conflicts" opens again (storage.ts). */
function proceed(): void {
  void act(openedProject().git.continueOperation());
}
/* "Abort Merge" and the like, which gives up what was resolved so far, and so asks first */
function abort(): void {
  const name = going();
  if (!name) {
    return;
  }
  dialog(
    `Abort ${name}`,
    h(
      'p',
      { class: 'dlg-hint' },
      `Everything is as it was before the ${name.toLowerCase()}: what was resolved of it so far is given up.`,
    ),
    `Abort ${name}`,
    () => void act(openedProject().git.abortOperation()),
  );
}
/* After a file was resolved: the files that are left are asked about, and where none is, what the repository is in the
   middle of can go on. */
export function settled(): void {
  const name = going();
  if (openedProject().git.conflicts.length) {
    askConflicts();
  } else if (name) {
    toast('All conflicts are resolved.', `Continue ${name}`, proceed);
  }
}
/* What the menu "Git" has at its top while files are in conflict or the repository is in the middle of something;
   nothing otherwise. It is not continued while a file is in conflict. */
export function goingEntries(): MenuEntry[] {
  const name = going();
  const conflicts = openedProject().git.conflicts.length;
  if (!name && !conflicts) {
    return [];
  }
  return [
    conflicts ? { label: 'Resolve Conflicts', action: askConflicts } : null,
    name
      ? {
          label: `Continue ${name}`,
          disabled: conflicts ? `${plural(conflicts, 'file')} in conflict` : null,
          action: proceed,
        }
      : null,
    name ? { label: `Abort ${name}`, action: abort } : null,
    '-',
  ];
}

/* what "Conflicts" does, while it is open, when the page was drawn again */
let follows: (() => void) | null = null;
/* The page was drawn again: "Conflicts", where it is open, shows the files that are in conflict now. It asked what
   each side did to the files that were in conflict when it opened, and one the page heard of after that was a row that
   never said so (record of spec 101, section 6). */
export const conflictsFollow = (): void => follows?.();
/* "Conflicts": the files in conflict, and what resolves them. One is open at a time. */
let asked: HTMLElement | null = null;
/* Asks how each conflict of a merge is to be settled, as far as each side's change of the file is read. */
export function askConflicts(): void {
  drop(asked);
  const git = openedProject().git;
  /* what each side did to a file, as far as it was read */
  const read = new Map<string, Conflict>();
  /* the files that are being read */
  const reading = new Set<string>();
  /* the files the table was last drawn with */
  let drawn = '';
  const keys = (): string => git.conflicts.map(keyOf).join('\n');
  const picked = new Set<string>();
  const one = (): FileOf | undefined =>
    picked.size === 1 ? git.conflicts.find(file => picked.has(keyOf(file))) : undefined;
  const did = (side: string | null | undefined): string =>
    side === undefined ? '' : side === null ? 'Deleted' : 'Modified';
  const view = (): ComponentChild => {
    const files = git.conflicts;
    drawn = keys();
    for (const key of [...picked]) {
      if (!files.some(file => keyOf(file) === key)) {
        picked.delete(key);
      }
    }
    if (!picked.size && files.length) {
      picked.add(keyOf(nth(files, 0)));
    }
    const rows: ConflictRow[] = files.map(file => {
      const sides = read.get(keyOf(file));
      return {
        key: keyOf(file),
        name: nameOf(file.file),
        where: crumbsOf(file.item)
          .map(one => one.name)
          .join(' / '),
        yours: did(sides?.yours),
        theirs: did(sides?.theirs),
      };
    });
    const sides = read.get([...picked][0] ?? '');
    return h(Conflicts, {
      words: (git.operation ? git.operation + ': ' : '') + `${plural(files.length, 'file')} in conflict`,
      rows,
      selected: picked,
      /* a file one side deleted, and one that is no text, is taken from a side */
      mergeable: !!one() && !!sides && sides.yours !== null && sides.theirs !== null && !sides.notText,
      on: {
        select: (key, more) => {
          if (!more) {
            picked.clear();
          }
          if (more && picked.has(key) && picked.size > 1) {
            picked.delete(key);
          } else {
            picked.add(key);
          }
          again();
        },
        yours: () => {
          accept('yours');
        },
        theirs: () => {
          accept('theirs');
        },
        merge: key => {
          if (key) {
            picked.clear();
            picked.add(key);
          }
          const file = one();
          const found = file && read.get(keyOf(file));
          if (!file || !found || found.yours === null || found.theirs === null || found.notText) {
            again();
            return;
          }
          close();
          openMerge(file);
        },
        close,
      },
    });
  };
  const popup: HTMLElement = raise(view());
  asked = popup;
  /* asks what each side did to the files nobody asked of yet: one that could not be read is asked of again the next
     time the table is drawn */
  const readSides = (): void => {
    for (const file of git.conflicts) {
      const key = keyOf(file);
      if (read.has(key) || reading.has(key)) {
        continue;
      }
      reading.add(key);
      git.conflict(file).then(
        found => {
          reading.delete(key);
          read.set(key, found);
          again();
        },
        () => void reading.delete(key),
      );
    }
  };
  const again = (): void => {
    if (!popup.isConnected) {
      return;
    }
    redraw(popup, view());
    readSides();
  };
  function close(): void {
    drop(popup);
    if (asked !== popup) {
      return;
    }
    asked = null;
    follows = null;
  }
  follows = () => {
    if (!popup.isConnected) {
      return void (follows = null);
    }
    if (keys() === drawn) {
      return;
    }
    if (git.conflicts.length) {
      again();
    } else {
      close();
    }
  };
  function accept(side: MergeSide): void {
    const files = git.conflicts.filter(file => picked.has(keyOf(file)));
    if (!files.length) {
      return;
    }
    void act(side === 'yours' ? git.acceptYours(files) : git.acceptTheirs(files)).then(() => {
      if (git.conflicts.length) {
        again();
        return;
      }
      close();
      settled();
    });
  }
  readSides();
}
/* a command of the IDE that left files in conflict where none was opens "Conflicts" */
onConflicts(askConflicts);

/* a file that is merged in a tab: what was read of it, the merge as it stands, the change that was gone to, and
   whether anything was taken, left out or typed */
interface Open {
  file: FileOf;
  asked: boolean;
  found?: Conflict;
  refused?: string;
  merge?: three.Merging;
  at: number;
  touched: boolean;
}
const open = new WeakMap<Item, Open>();
/* the merge that is open of an item */
export const mergeShownOf = (item: Item): Open | undefined => open.get(item);
/* no merge is open of an item */
export const showsNoMerge = (item: Item): boolean => open.delete(item);
export const isMerge = (item: Item): boolean => open.has(item);

/* "Merge": opens the three panes of a file in conflict in a tab of its own; a tab that was closed starts anew */
export function openMerge(file: FileOf): void {
  const item = tabItem(`merge/${keyOf(file)}`, 'Merge: ' + nameOf(file.file), 'Merge');
  if (!open.has(item) || !state.tabs.includes(item)) {
    open.set(item, { file, asked: false, at: -1, touched: false });
  }
  openDoc(item);
}
