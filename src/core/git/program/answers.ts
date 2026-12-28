/* git on a person's computer, as it answers the questions of the port (etalii.adp spec 109, research R2): each question
   is one row of the table (run.ts), run as it always was, and what git wrote is read here into the answer the port
   names. This is the one place where git's text is read. */
import {
  type AnswerOf,
  type ChangesRead,
  type CommitRead,
  type FileRead,
  type Git,
  type LineRead,
  type MomentRead,
  type TreeFileRead,
  referenceGit,
} from '../port';
import { CHANGES_START } from './run/table';
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';
import { GitRefused, type GitRow, ROWS, type Ran, type RowValues, runGit, tracked } from './run';
import { parseRefs, parseRemotes, parseStatus } from './answers/parse-status';
import { namesIn } from '../../platform/fields';
import { leading, nth, present } from '../../platform/present';

export { git } from '../port';

/* reads a log in the format of the table: a commit ends with a NUL, and its fields have the unit separator between
   them */
export function parseCommits(out: string): CommitRead[] {
  const commits: CommitRead[] = [];
  for (const record of out.split('\0')) {
    const fields = record.replace(/^\n+/, '').split('\x1f');
    if (!fields[0] || fields.length < 6) {
      continue;
    }
    const [hash, short, parents, author, email, at, committer, committed, ...message] = leading(fields, 6);
    commits.push({
      hash,
      short,
      parents: parents ? parents.split(' ') : [],
      author,
      email,
      at,
      committer: committer ?? '',
      committed: committed ?? '',
      message: message.join('\x1f').replace(/(?<!\n)\n+$/, ''),
    });
  }
  return commits;
}

/* reads `log --format=%H %ct`: a line for each commit */
export function parseTimeline(out: string): MomentRead[] {
  const moments: MomentRead[] = [];
  for (const line of out.split('\n')) {
    const space = line.indexOf(' ');
    if (space > 0) {
      moments.push({ hash: line.slice(0, space), at: Number(line.slice(space + 1)) || 0 });
    }
  }
  return moments;
}

/* what a link to another repository in a tree is: no file of this one */
const SUBMODULE = '160000';
/* Reads `log --raw -z` in the format of the table: a commit, then for each file a part with its modes, its objects and
   its letter, and a part with its path. */
export function parseChanges(out: string): ChangesRead[] {
  const read: ChangesRead[] = [];
  const parts = out.split('\0');
  for (let at = 0; at < parts.length; at++) {
    const part = nth(parts, at).trimStart();
    if (part.startsWith(CHANGES_START)) {
      const [hash, author, ...subject] = leading(part.slice(1).split('\x1f'), 2);
      read.push({ hash, author, subject: subject.join('\x1f').trimEnd(), files: [] });
    } else if (part.startsWith(':')) {
      /* :mode mode object object letter, and the path as the next part */
      const [before, after, , blob, letter] = leading(part.slice(1).split(' '), 5);
      const path = parts[++at];
      const gone = letter.startsWith('D');
      if (path && (gone ? before : after) !== SUBMODULE) {
        read[read.length - 1]?.files.push({
          path,
          state: STATES[letter.slice(0, 1)] ?? ChangeState.MODIFIED,
          blob: gone ? '' : blob,
        });
      }
    }
  }
  return read;
}
/* reads `ls-tree -r -z`: mode, type and object, a tab, and the path */
export function parseTree(out: string): TreeFileRead[] {
  const files: TreeFileRead[] = [];
  for (const entry of out.split('\0')) {
    const tab = entry.indexOf('\t');
    const [, type, blob] = entry.slice(0, Math.max(tab, 0)).split(' ');
    if (type === 'blob' && blob) {
      files.push({ path: entry.slice(tab + 1), blob });
    }
  }
  return files;
}

/* Reads what git says of every line (`blame --porcelain`): a line of the file starts with a tab, the line before the
   lines of a commit names it, and what is said of a commit is said once, where it comes first. */
export function parseBlame(out: string): LineRead[] {
  const commits = new Map<string, LineRead>();
  const lines: LineRead[] = [];
  let now: LineRead | undefined;
  for (const line of out.split('\n')) {
    if (line.startsWith('\t')) {
      if (now) {
        lines.push(now);
      }
      continue;
    }
    const named = /^([0-9a-f]{40,64}) \d+ \d+(?: \d+)?$/.exec(line);
    if (named) {
      now = commits.get(nth(named, 1));
      if (!now) {
        commits.set(nth(named, 1), (now = { hash: nth(named, 1), author: '', at: '', message: '' }));
      }
      continue;
    }
    if (!now) {
      continue;
    }
    const space = line.indexOf(' ');
    const [key, value] = space < 0 ? [line, ''] : [line.slice(0, space), line.slice(space + 1)];
    if (key === 'author') {
      now.author = value;
    } else if (key === 'author-time') {
      now.at = new Date(Number(value) * 1000).toISOString();
    } else if (key === 'summary') {
      now.message = value;
    }
  }
  return lines;
}

/* Reads what `status --porcelain=v2 -z --ignored=matching` says is ignored. An entry of a file that has another name
   is followed by where it was, which is no entry, whatever it reads as. */
export function parseIgnored(out: string): string[] {
  const ignored: string[] = [];
  const parts = out.split('\0');
  for (let at = 0; at < parts.length; at++) {
    if (nth(parts, at).startsWith('! ')) {
      ignored.push(nth(parts, at).slice(2));
    } else if (nth(parts, at).startsWith('2 ')) {
      at++;
    }
  }
  return ignored;
}

const STATES: Record<string, ChangeState> = {
  A: ChangeState.ADDED,
  D: ChangeState.DELETED,
  R: ChangeState.RENAMED,
  C: ChangeState.ADDED,
};
/* reads `diff -z --name-status`: a letter and a path, each ended by a NUL, and two paths where a file has another
   name */
export function parseFiles(out: string): FileRead[] {
  const files: FileRead[] = [];
  const parts = out.split('\0');
  for (let at = 0; at + 1 < parts.length; at++) {
    const letter = nth(parts, at)[0];
    if (!letter) {
      continue;
    }
    if (letter === 'R' || letter === 'C') {
      const previous = parts[++at];
      files.push({
        path: nth(parts, ++at),
        state: present(STATES[letter], 'STATES[letter]'),
        ...(letter === 'R' ? { previous } : {}),
      });
    } else {
      files.push({ path: nth(parts, ++at), state: STATES[letter] ?? ChangeState.MODIFIED });
    }
  }
  return files;
}

/* ---- every question, by its row ---------------------------------------------------------------------------------- */

/* the first line of what git wrote */
const line = (out: string): string => nth(out.split('\n'), 0).trim();
const lines = (out: string): string[] => out.split('\n').filter(Boolean);
const nothing = (): void => undefined;
const commits = (ran: Ran): CommitRead[] => parseCommits(ran.out);

/* how git says that a commit has no such file, and that a conflict has no such side */
const NO_SUCH_FILE = /^fatal: path '.*' (?:does not exist in|exists on disk, but not in) /;
const NOT_AT_STAGE = /^fatal: path '.*' (?:is in the index, but not at stage \d|does not exist)/;

const READ: { [N in GitRow]: (ran: Ran) => AnswerOf<N> } = {
  version: ran => ran.out,
  remotes: ran => lines(ran.out),
  remoteAddress: ran => line(ran.out),
  remotesWithAddresses: ran => parseRemotes(ran.out),
  remoteAdd: nothing,
  remoteRename: nothing,
  remoteSetUrl: nothing,
  remoteRemove: nothing,
  /* a line for each tag: its commit, a tab, and refs/tags/ and its name */
  remoteTags: ran =>
    lines(ran.out)
      .map(one => one.split('\t')[1] ?? '')
      .filter(name => name.startsWith('refs/tags/'))
      .map(name => name.slice('refs/tags/'.length)),
  headBranch: ran => line(ran.out),
  headTag: ran => line(ran.out),
  lastCommit: ran => {
    const last = ran.out.trim().split('\x1f');
    return last.length === 5
      ? { hash: nth(last, 0), short: nth(last, 1), author: nth(last, 2), date: nth(last, 3), subject: nth(last, 4) }
      : null;
  },
  aheadBehind: ran => {
    const [ahead, behind] = leading(line(ran.out).split(/\s+/).map(Number), 2);
    return { ahead, behind };
  },
  where: ran => {
    const [top, own, common] = leading(ran.out.split('\n'), 3);
    return { top, own, common };
  },
  status: ran => ({ ...parseStatus(ran.out), ignored: parseIgnored(ran.out) }),
  checkIgnore: ran =>
    ran.out
      .split('\0')
      .filter(Boolean)
      .map(path => path.slice('./'.length)),
  refs: ran => parseRefs(ran.out),
  log: commits,
  logAll: commits,
  timeline: ran => parseTimeline(ran.out),
  changes: ran => parseChanges(ran.out),
  stoodAt: ran => ran.out.trim(),
  tree: ran => parseTree(ran.out),
  /* a line for each object: its size, or its name and that it is missing */
  sizes: ran => lines(ran.out).map(one => (/^\d+$/.test(one) ? Number(one) : 0)),
  containing: ran =>
    ran.out.split('\n').flatMap(name => {
      const found = /^refs\/(?:heads|remotes)\/(.+)$/.exec(name.trim());
      return found && !nth(found, 1).endsWith('/HEAD') ? [nth(found, 1)] : [];
    }),
  show: ran => {
    /* the commit ends with a NUL, and the files it names follow */
    const end = ran.out.indexOf('\0');
    const [commit = null] = parseCommits(end < 0 ? ran.out : ran.out.slice(0, end + 1));
    return { commit, files: end < 0 ? [] : parseFiles(ran.out.slice(end + 1).replace(/^\n+/, '')) };
  },
  fileAt: ran => ran.bytes,
  diff: ran => parseFiles(ran.out),
  blame: ran => parseBlame(ran.out),
  outgoing: commits,
  mergePreview: ran => ({ clean: ran.code === 0, conflicts: lines(ran.out).slice(1) }),
  checkName: nothing,
  add: nothing,
  commit: nothing,
  commitAs: nothing,
  restore: nothing,
  clean: nothing,
  forget: nothing,
  fetch: nothing,
  merge: nothing,
  rebase: nothing,
  mergeGoing: nothing,
  rebaseGoing: nothing,
  push: nothing,
  pushNew: nothing,
  branch: nothing,
  switch: nothing,
  switchDetached: nothing,
  branchRename: nothing,
  branchDelete: nothing,
  cherryPick: nothing,
  revert: nothing,
  reset: nothing,
  cherryPickGoing: nothing,
  revertGoing: nothing,
  patch: ran => ran.bytes,
  apply: nothing,
  conflictSide: ran => ran.bytes,
  resolveWith: nothing,
  cloneBare: nothing,
  worktree: nothing,
  init: nothing,
  clone: nothing,
};

/* a refusal that is an answer: what is not there */
const orNone =
  <V extends unknown[]>(ask: (within: string, ...values: V) => Promise<Buffer | null>, none: RegExp) =>
  (within: string, ...values: V): Promise<Buffer | null> =>
    ask(within, ...values).catch((error: unknown) => {
      if (error instanceof GitRefused && none.test(error.words)) {
        return null;
      }
      throw error;
    });

/** A git that answers every question by running its row and reading what git wrote. */
function answering(): Git {
  const asked = <N extends GitRow>(name: N): Git[N] =>
    ((within: string, ...values: RowValues<N>) => runGit(within, name, ...values).then(READ[name])) as Git[N];
  return {
    ...(Object.fromEntries(namesIn(READ).map(name => [name, asked(name)])) as Git),
    fileAt: orNone(asked('fileAt'), NO_SUCH_FILE),
    conflictSide: orNone(asked('conflictSide'), NOT_AT_STAGE),
  };
}

/** A git that another than git answers, asked as the program asks git: what a question takes is what the table takes
    for its row, checked there first, and every question is counted and timed as a start of git is. */
export function checked(given: Git): Git {
  const asked = <N extends GitRow>(name: N): Git[N] =>
    ((within: string, ...values: RowValues<N>) =>
      tracked(name, values, () => {
        const ask = given[name] as ((within: string, ...values: RowValues<N>) => Promise<unknown>) | undefined;
        return ask ? ask(within, ...values) : Promise.reject(new GitRefused('git is not asked that here.', 1));
      })) as Git[N];
  return Object.fromEntries(ROWS.map(name => [name, asked(name)])) as Git;
}

/** The git of the computer. */
export const programGit: Git = answering();
referenceGit(programGit);
