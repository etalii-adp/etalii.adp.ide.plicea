/* The difference viewer: both texts of a file, between two commits or between a commit and the file as it is on disk,
   as a tab of the document area. It is to read: nothing is taken over from one side to the other. */
import { h } from 'preact';
import { $maybe, draw } from '../../../dom';
import { Refused, type Between, type FileDifference, type FileNamed, type Item } from '../../../../../storage';
import { tabItem } from '../../model/shown-items';
import { openDoc } from '../../open';
import { state } from '../../state';
import { openedProject } from '../../storage';
import { plural } from '../../../../../storage/text';
import { compared } from '../../../../../git/diff/difference';
import { changedWithin } from '../../../../../git/diff/words';
import { Difference } from './diff.tsx';
import type { DiffLine, DiffRow } from './diff-shared';
import type { Pieces } from '../../../../../git/diff/words';
import type { PageTool } from '../tool-parts';
import { nth } from '../../../../../platform/present';

/* what the file as it is on disk is called beside a commit */
export const CURRENT = 'Current version';

/* a difference to show: of which file, between what, and what the tab and both sides are called */
export interface DiffOf {
  file: FileNamed;
  name: string;
  between: Between;
  before: string;
  after: string;
  /* true where nothing is before: the commit after is the first one of its repository */
  first?: boolean;
}
/* a difference that has a tab: what was read of it, for which state of the repository, and how it is looked at */
interface Open extends DiffOf {
  asked: string;
  found?: FileDifference;
  refused?: string;
  unified: boolean;
  /* the difference that was gone to last */
  at: number;
}
const open = new WeakMap<Item, Open>();
export const isDiff = (item: Item): boolean => open.has(item);

/* opens the difference of a file in a tab of its own; asked for again, it is the tab that is there */
export function openDiff(of: DiffOf): void {
  const where = 'item' in of.file ? `${of.file.item.id}/${of.file.file}` : of.file.path;
  /* a file of a linked repository is another than the one the project's own has at the same path */
  const root = of.between.root ? of.between.root + ':' : '';
  const item = tabItem(
    `diff/${root}${where}/${of.between.from ?? ''}/${of.between.to ?? ''}`,
    'Diff: ' + of.name,
    'Difference',
  );
  if (!open.has(item)) {
    open.set(item, { ...of, asked: '', unified: false, at: -1 });
  }
  openDoc(item);
}

/* how much of a hash names a commit over a text */
const short = (hash: string): string => hash.slice(0, 7);
/* "Show Diff" of a file that is not committed: what is checked out beside the file as it is on disk; was is where the
   file was before it was renamed */
export function diffLocal(file: FileNamed, name: string, was = ''): void {
  const git = openedProject().git;
  const head = git.refs.find(ref => ref.kind !== 'tag' && ref.name === git.branch)?.hash ?? git.branch;
  openDiff({ file, name, between: was ? { was } : {}, before: short(head) || 'HEAD', after: CURRENT });
}
/* "Show Diff" of a file of a commit: what the commit did to it, which is the commit beside its first parent */
export function diffOfCommit(
  file: FileNamed,
  name: string,
  commit: { readonly hash: string; readonly parents: readonly string[] },
  was = '',
  root = '',
): void {
  const from = commit.parents[0];
  openDiff({
    file,
    name,
    between: {
      ...(from === undefined ? {} : { from }),
      to: commit.hash,
      ...(was ? { was } : {}),
      ...(root ? { root } : {}),
    },
    before: from ? short(from) : '',
    after: short(commit.hash),
    first: !from,
  });
}
/* "Compare with Local" and "Compare with Branch": a file as a commit or a branch has it beside the file as it is on
   disk; a branch is called by its name */
export function diffWithLocal(file: FileNamed, name: string, at: string, called = short(at)): void {
  openDiff({ file, name, between: { from: at }, before: called, after: CURRENT });
}

/* The lines of both texts as the viewer shows them. Lines of the one text alone that are followed by lines of the
   other alone are one difference: side by side they stand next to each other as changed lines, and what one side
   has more of is deleted or added. A line ends with its line feed, and a carriage return before it is no
   difference. */
export function rowsOf(before: string, after: string, unified: boolean): { rows: DiffRow[]; count: number } {
  const lines = (text: string): string[] => {
    const all = text.split('\n').map(line => line.replace(/\r$/, ''));
    if (all.at(-1) === '') {
      all.pop();
    }
    return all;
  };
  const marked = compared(lines(before), lines(after));
  const rows: DiffRow[] = [];
  let [left, right, count] = [0, 0, 0];
  for (let at = 0; at < marked.length;) {
    if (nth(marked, at).mark === ' ') {
      rows.push({
        kind: '',
        at: count,
        before: { number: ++left, text: nth(marked, at).text },
        after: { number: ++right, text: nth(marked, at).text },
      });
      at++;
      continue;
    }
    const gone: string[] = [];
    const come: string[] = [];
    for (; at < marked.length && nth(marked, at).mark !== ' '; at++) {
      (nth(marked, at).mark === '-' ? gone : come).push(nth(marked, at).text);
    }
    const kind = gone.length && come.length ? 'changed' : gone.length ? 'deleted' : 'added';
    /* what changed within the lines of the difference, word by word */
    const within = changedWithin(gone, come);
    const lineOf = (number: number, text: string, pieces: Pieces | undefined): DiffLine =>
      pieces ? { number, text, pieces } : { number, text };
    if (unified) {
      gone.forEach((text, line) =>
        rows.push({ kind: 'deleted', at: count, before: lineOf(++left, text, within.gone[line]) }),
      );
      come.forEach((text, line) =>
        rows.push({ kind: 'added', at: count, after: lineOf(++right, text, within.come[line]) }),
      );
    } else {
      for (let line = 0; line < Math.max(gone.length, come.length); line++) {
        rows.push({
          kind: line < gone.length && line < come.length ? kind : line < gone.length ? 'deleted' : 'added',
          at: count,
          ...(line < gone.length ? { before: lineOf(++left, nth(gone, line), within.gone[line]) } : {}),
          ...(line < come.length ? { after: lineOf(++right, nth(come, line), within.come[line]) } : {}),
        });
      }
    }
    count++;
  }
  return { rows, count };
}

/* draws the difference a tab is of; what is compared with the disk is read again when the repository's state moved */
export const diffTool: PageTool = (area, item) => {
  const shown = open.get(item);
  if (!shown) {
    draw(area, null);
    return;
  }
  /* the document area is one for every tab: an answer that comes after another tab was shown is kept for when this
     one shows again, and is drawn over nothing */
  const again = (): void => {
    if (area.isConnected && open.get(item) === shown && state.document.id === item.id) {
      diffTool(area, item);
    }
  };
  /* what two commits have stays; what is on disk is another once git or a file says so */
  const asked = shown.between.to ? 'kept' : `${openedProject().git.revision}/${openedProject().content.revision}`;
  if (shown.asked !== asked) {
    shown.asked = asked;
    openedProject()
      .git.diff(shown.file, shown.between)
      .then(
        found => {
          if (shown.asked !== asked) {
            return;
          }
          shown.found = found;
          delete shown.refused;
          again();
        },
        (error: unknown) => {
          if (shown.asked !== asked) {
            return;
          }
          shown.refused = error instanceof Refused ? error.message : 'The difference could not be read.';
          again();
        },
      );
  }
  /* before the first commit of a repository there is no file */
  const found = shown.found && shown.first ? { ...shown.found, before: null } : shown.found;
  const { rows, count } =
    found && !found.notText ? rowsOf(found.before ?? '', found.after ?? '', shown.unified) : { rows: [], count: 0 };
  const none = (side: string, text: string | null | undefined): string =>
    found && text === null ? (side ? `${side} (no such file)` : 'No such file') : side;
  draw(
    area,
    h(Difference, {
      key: item.id,
      shown: {
        before: none(shown.before, found?.before),
        after: none(shown.after, found?.after),
        words: shown.refused ?? (found ? found.notText : ' '),
        rows,
        count: !found || found.notText ? '' : count ? plural(count, 'difference') : 'Contents are identical',
        unified: shown.unified,
        at: shown.at,
      },
      on: {
        view: unified => {
          shown.unified = unified;
          again();
        },
        go: by => {
          if (!count) {
            return;
          }
          shown.at = shown.at < 0 || shown.at >= count ? (by > 0 ? 0 : count - 1) : (shown.at + by + count) % count;
          again();
          $maybe(`.diff [data-d="${shown.at}"]`, area)?.scrollIntoView({ block: 'center' });
        },
      },
    }),
  );
};
