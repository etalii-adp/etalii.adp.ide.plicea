/* Conflicts, as a JetBrains IDE has them (FR-026, FR-035). "Conflicts" lists the files git has in conflict: each is
   resolved as one side has it, or merged. "Merge" is a tab of the document area with three panes: yours on the left,
   the result in the middle, theirs on the right; every change is taken from a side or left out, the result is typed
   in, and "Apply" writes it and has git know the file as resolved. What the repository is in the middle of is
   continued or aborted from the menu "Git". */
import { h, type ComponentChild } from 'preact';
import { $maybe, draw, drop, raise, redraw } from '../../dom';
import { dialog, toast, type MenuEntry } from '../../popups';
import { Refused, type Conflict, type Done, type FileOf, type Item } from '../../../../storage';
import { plural } from '../../../../storage/text';
import { crumbsOf, rootItem, tabItem } from '../model';
import { openDoc } from '../open';
import { state, toolChanged, update } from '../state';
import { act, onConflicts, openedProject } from '../storage';
import { Conflicts, Merge } from './merge.tsx';
import type { ConflictRow, MergeBlock, MergeLine, MergeSide } from './merge-shared';
import type { PageTool } from './shared';
import * as three from '../../../../git/diff/three-way';
import { changedWithin } from '../../../../git/diff/words';
import { present } from '../../../../platform/present';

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
function settled(): void {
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
      picked.add(keyOf(files[0]));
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
export const isMerge = (item: Item): boolean => open.has(item);

/* "Merge": opens the three panes of a file in conflict in a tab of its own; a tab that was closed starts anew */
export function openMerge(file: FileOf): void {
  const item = tabItem(`merge/${keyOf(file)}`, 'Merge: ' + nameOf(file.file), 'Merge');
  if (!open.has(item) || !state.tabs.includes(item)) {
    open.set(item, { file, asked: false, at: -1, touched: false });
  }
  openDoc(item);
}
/* closes the tab of a merge; the tab before it opens */
function close(item: Item): void {
  open.delete(item);
  const at = state.tabs.indexOf(item);
  if (at >= 0) {
    update('tabs', tabs => void tabs.splice(at, 1));
  }
  if (state.document === item) {
    openDoc(state.tabs[Math.max(0, at - 1)] || rootItem());
  } else {
    toolChanged();
  }
}

/* a side as its pane shows it: its lines, numbered, in the parts of the merge */
function blocksOf(merge: three.Merging, side: MergeSide): MergeBlock[] {
  let [number, change] = [0, -1];
  return merge.chunks.map(chunk => {
    const numbered = (): MergeLine[] => chunk[side].map(text => ({ number: ++number, text }));
    if (chunk.kind === 'same') {
      return { change: -1, kind: '', waits: false, lines: numbered() };
    }
    change++;
    /* what the other side alone changed is to this side what both started from */
    if (chunk.kind !== 'both' && chunk.kind !== 'conflict' && chunk.kind !== side) {
      return { change, kind: '', waits: false, lines: numbered() };
    }
    /* what this side changed within the lines both started from, word by word */
    const within = changedWithin(chunk.base, chunk[side]).come;
    const lines = numbered().map((line, at) => (within[at] ? { ...line, pieces: within[at] } : line));
    return {
      change,
      kind:
        chunk.kind === 'conflict'
          ? 'conflict'
          : !chunk.base.length
            ? 'added'
            : !chunk[side].length
              ? 'deleted'
              : 'changed',
      waits: three.open(merge, merge.changes[change], side),
      lines,
    };
  });
}
/* what each line of the result is of: a change that still waits, a conflict that does, or nothing; the lines of the
   change that was gone to say so */
function marksOf(merge: three.Merging, at: number): string[] {
  return merge.parts.flatMap((part, index) => {
    const change = merge.changes.findIndex(one => one.at === index);
    const found = merge.changes[change];
    const waits = found && (three.open(merge, found, 'yours') || three.open(merge, found, 'theirs'));
    const mark =
      (waits ? (merge.chunks[index].kind === 'conflict' ? 'conflict' : 'changed') : '') +
      (found && change === at ? ' at' : '');
    return part.map(() => mark.trim());
  });
}
const countOf = (merge: three.Merging): string => {
  const { changes, conflicts } = three.waiting(merge);
  return changes || conflicts
    ? `${changes ? plural(changes, 'change') : 'No changes'}. ${conflicts ? plural(conflicts, 'conflict') : 'No conflicts'}.`
    : 'All changes have been processed.';
};

/* draws the three panes of the file a tab is of; the file is read once, when the tab opens */
export const mergeTool: PageTool = (area, item) => {
  const shown = open.get(item);
  if (!shown) {
    draw(area, null);
    return;
  }
  const again = (): void => {
    if (area.isConnected && open.get(item) === shown && state.document === item) {
      mergeTool(area, item);
    }
  };
  if (!shown.asked) {
    shown.asked = true;
    openedProject()
      .git.conflict(shown.file)
      .then(
        found => {
          shown.found = found;
          if (!found.notText) {
            shown.merge = three.merging(found.base ?? '', found.yours ?? '', found.theirs ?? '');
          }
          again();
        },
        (error: unknown) => {
          shown.refused = error instanceof Refused ? error.message : 'The file could not be read.';
          again();
        },
      );
  }
  const { merge, file } = shown;
  /* a command that resolves the file closes its tab, and what is left is asked about */
  const resolved = (command: Promise<Done>): void => {
    void act(command).then(done => {
      if (!done) {
        return;
      }
      close(item);
      settled();
    });
  };
  /* the result goes with the line ends the file had */
  const result = (): string => {
    const text = merge ? three.resultOf(merge) : '';
    return (shown.found?.base ?? shown.found?.yours ?? '').includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
  };
  const change = (how: () => void): void => {
    if (!merge) {
      return;
    }
    how();
    shown.touched = true;
    again();
  };
  draw(
    area,
    h(Merge, {
      key: item.id,
      shown: {
        words: shown.refused ?? (shown.found ? shown.found.notText : ' '),
        yours: merge ? blocksOf(merge, 'yours') : [],
        theirs: merge ? blocksOf(merge, 'theirs') : [],
        result: merge ? three.resultOf(merge) : '',
        marks: merge ? marksOf(merge, shown.at) : [],
        count: merge ? countOf(merge) : '',
        at: shown.at,
      },
      on: {
        go: by => {
          const count = merge?.changes.length ?? 0;
          if (!merge || !count) {
            return;
          }
          shown.at = shown.at < 0 || shown.at >= count ? (by > 0 ? 0 : count - 1) : (shown.at + by + count) % count;
          again();
          /* each pane goes to the change by itself: the sides to their part of it, the result to its lines */
          for (const side of ['yours', 'theirs']) {
            $maybe(`#mg-${side} [data-c="${shown.at}"]`, area)?.scrollIntoView({ block: 'center' });
          }
          $maybe('#mg-gutter .at', area)?.scrollIntoView({ block: 'center' });
          const [gutter, text] = [$maybe('#mg-gutter', area), $maybe('#mg-text', area)];
          if (gutter && text) {
            text.scrollTop = gutter.scrollTop;
          }
        },
        take: (at, side) => {
          change(() => {
            three.take(present(merge, 'merge'), at, side);
          });
        },
        ignore: (at, side) => {
          change(() => {
            three.ignore(present(merge, 'merge'), at, side);
          });
        },
        all: which => {
          change(() => {
            three.applyAll(present(merge, 'merge'), which);
          });
        },
        typed: text => {
          change(() => {
            three.typed(present(merge, 'merge'), text);
          });
        },
        accept: side => {
          resolved(
            side === 'yours' ? openedProject().git.acceptYours([file]) : openedProject().git.acceptTheirs([file]),
          );
        },
        /* nothing is written; what was taken and typed is given up, which is asked first */
        cancel: () => {
          if (!shown.touched) {
            close(item);
            return;
          }
          dialog(
            'Cancel Merge',
            h('p', { class: 'dlg-hint' }, 'The result is not written: what was taken and typed here is given up.'),
            'Exit Without Applying',
            () => {
              close(item);
            },
            'Keep Merging',
          );
        },
        apply: () => {
          if (!merge) {
            return;
          }
          const { changes, conflicts } = three.waiting(merge);
          const write = (): void => {
            resolved(openedProject().git.resolve(file, result()));
          };
          if (!changes && !conflicts) {
            write();
            return;
          }
          dialog(
            'Apply Changes',
            h(
              'p',
              { class: 'dlg-hint' },
              `${[changes ? plural(changes, 'change') : '', conflicts ? plural(conflicts, 'conflict') : ''].filter(Boolean).join(' and ')} ${changes + conflicts === 1 ? 'was' : 'were'} not processed. The result is written as it stands, and the file is marked as resolved.`,
            ),
            'Apply',
            write,
          );
        },
      },
    }),
  );
};
