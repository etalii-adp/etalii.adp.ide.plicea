/* Draws a merge: its three texts, its conflicts and what is chosen of them. */
import * as three from '../../../../../../git/diff/three-way';
import { type Done, type Item, Refused } from '../../../../../../storage';
import { mergeShownOf, settled, showsNoMerge } from '../merge';
import { state, toolChanged, update } from '../../../state';
import { openDoc } from '../../../open';
import { rootItem } from '../../../model';
import type { MergeBlock, MergeLine, MergeSide } from '../merge-shared';
import { changedWithin } from '../../../../../../git/diff/words';
import { plural } from '../../../../../../storage/text';
import type { PageTool } from '../../tool-parts';
import { $maybe, draw } from '../../../../dom';
import { act, openedProject } from '../../../storage';
import { h } from 'preact';
import { Merge } from '../merge.tsx';
import { nth, present } from '../../../../../../platform/present';
import { dialog } from '../../../../dialogs/popups';

/* closes the tab of a merge; the tab before it opens */
function close(item: Item): void {
  showsNoMerge(item);
  const at = state.tabs.indexOf(item);
  if (at >= 0) {
    update('tabs', tabs => void tabs.splice(at, 1));
  }
  if (state.document === item) {
    openDoc(state.tabs[Math.max(0, at - 1)] ?? rootItem());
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
      waits: three.open(merge, nth(merge.changes, change), side),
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
      (waits ? (nth(merge.chunks, index).kind === 'conflict' ? 'conflict' : 'changed') : '') +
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
  const shown = mergeShownOf(item);
  if (!shown) {
    draw(area, null);
    return;
  }
  const again = (): void => {
    if (area.isConnected && mergeShownOf(item) === shown && state.document === item) {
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
