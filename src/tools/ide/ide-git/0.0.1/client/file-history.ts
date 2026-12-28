/* "Show History": the commits of what is checked out that changed a file, as a tab of the Git tool window. The tab is
   the Git tool window's to show (git.ts); what it is of, and what was read of it, is kept here. */
import { h, type ComponentChild } from 'preact';
import { menu } from './reach';
import type { Commit, FileNamed } from '../../../../../core/client/portal/tool/kit';
import { Refused } from '../../../../../core/storage/backend';
import { History } from './git.tsx';
import { KEYS } from '../../../../../core/client/portal/tool/kit';
import { own } from './reach';
import { project } from './reach';
import { inFull, whenOf } from '../../../../../core/storage/text';
import { diffOfCommit } from './reach';
import { sameText } from '../../../../../core/platform/texts/same-text';
import { nth } from '../../../../../core/platform/present';

/* the file whose history shows: what was read of it, for which state of the repository, and the commit that is
   selected */
interface Shown {
  file: FileNamed;
  name: string;
  asked: string;
  commits: readonly Commit[];
  next: string;
  further: boolean;
  words: string;
  selected: string;
}
let shown: Shown | null = null;
/* the part that draws the tab reads it, and is drawn again when it changed */
const mine = own();

/* what the tab says of itself, while there is one */
export const historyNamed = (): string | null => {
  mine.read();
  return shown ? `History: ${shown.name}` : null;
};
/* the history of a file is what the tab shows from now on; asked for again, it is read again */
export function openHistory(file: FileNamed, name: string): void {
  shown = { file, name, asked: '', commits: [], next: '', further: false, words: ' ', selected: '' };
  mine.changed();
}
/* Closes the history of a file. */
export function closeHistory(): void {
  shown = null;
  mine.changed();
}

/* reads the history from its start, where the repository is another than when it was read */
function read(of: Shown): void {
  const asked = String(project.git.revision);
  if (of.asked === asked) {
    return;
  }
  of.asked = asked;
  project.git.fileHistory(of.file).then(
    part => {
      if (shown !== of || of.asked !== asked) {
        return;
      }
      [of.commits, of.next, of.words] = [part.commits, part.next, part.commits.length ? '' : 'No commit changed it.'];
      if (!of.commits.some(commit => commit.hash === of.selected)) {
        of.selected = of.commits[0]?.hash ?? '';
      }
      mine.changed();
    },
    (error: unknown) => {
      if (shown !== of || of.asked !== asked) {
        return;
      }
      [of.commits, of.next] = [[], ''];
      of.words = error instanceof Refused ? error.message : 'The history could not be read.';
      mine.changed();
    },
  );
}
/* reads the commits after the ones that are here, once the list is scrolled near its end */
function readOn(of: Shown, rows: HTMLElement): void {
  if (!of.next || of.further || rows.scrollTop + rows.clientHeight < rows.scrollHeight - 400) {
    return;
  }
  const [asked, after] = [of.asked, of.next];
  of.further = true;
  project.git
    .fileHistory(of.file, after)
    .then(
      part => {
        if (shown !== of || of.asked !== asked) {
          return;
        }
        [of.commits, of.next] = [[...of.commits, ...part.commits], part.next];
      },
      () => {
        if (shown === of && of.asked === asked) {
          of.next = '';
        }
      },
    )
    .finally(() => {
      of.further = false;
      mine.changed();
    });
}
/* "Show Diff" of a commit of the history: what it did to the file */
const diff = (of: Shown, commit: Commit): void => {
  diffOfCommit(of.file, of.name, commit);
};

/* the tab as it is drawn */
export function history(now: Date): ComponentChild {
  mine.read();
  const of = shown;
  if (!of) {
    return null;
  }
  read(of);
  const chosen = of.commits.find(commit => commit.hash === of.selected);
  const pick = (hash: string): Commit | undefined => {
    of.selected = hash;
    mine.changed();
    return of.commits.find(commit => sameText(commit.hash, hash));
  };
  return h(History, {
    name: of.name,
    words: of.words,
    rows: of.commits.map(commit => ({
      hash: commit.hash,
      message: nth(commit.message.split('\n'), 0),
      author: commit.author,
      when: whenOf(commit.at, now),
      inFull: inFull(commit.at),
      selected: commit === chosen,
    })),
    chosen: chosen
      ? { message: chosen.message, hash: chosen.hash, author: chosen.author, inFull: inFull(chosen.at) }
      : null,
    on: {
      select: hash => void pick(hash),
      diff: hash => {
        const commit = pick(hash);
        if (commit) {
          diff(of, commit);
        }
      },
      menu: (hash, x, y) => {
        const commit = pick(hash);
        if (commit) {
          menu(
            [
              {
                label: 'Show Diff',
                shortcut: KEYS.diff,
                icon: 'diff',
                action: () => {
                  diff(of, commit);
                },
              },
            ],
            x,
            y,
          );
        }
      },
      scrolled: rows => {
        readOn(of, rows);
      },
    },
  });
}
