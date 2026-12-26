/* git on a person's computer, as it answers the questions of the port (etalii.adp spec 109, research R2): each question
   is one row of the table (run.ts), run as it always was, and what git wrote is read here into the answer the port
   names. This is the one place where git's text is read. */
import { ChangeState, RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import {
  referenceGit,
  type AnswerOf,
  type ChangesRead,
  type CommitRead,
  type FileRead,
  type Git,
  type LineRead,
  type MomentRead,
  type StatusRead,
  type TreeFileRead,
} from '../port';
import type { RefRead, RemoteRead } from '../../platform/git-state';
import { CHANGES_START, GitRefused, ROWS, runGit, tracked, type GitRow, type Ran, type RowValues } from './run';

export { git } from '../port';

/* ---- what git wrote, read ---------------------------------------------------------------------------------------- */

/* The state of one entry of `status --porcelain=v2`, by its two letters: what is staged, then what is in the folder. A
   file that is gone is deleted whatever was staged of it; one that git was told of and has no commit of is added. */
function stateOf(xy: string): ChangeState {
  if (xy.includes('D')) {
    return ChangeState.DELETED;
  }
  if (xy.includes('A')) {
    return ChangeState.ADDED;
  }
  if (xy.includes('R') || xy.includes('C')) {
    return ChangeState.RENAMED;
  }
  return ChangeState.MODIFIED;
}
/* reads `status --porcelain=v2 -z --branch`: its headers, and an entry for every file, each ended by a NUL */
export function parseStatus(out: string): StatusRead {
  const read: StatusRead = { head: '', branch: '', upstream: '', ahead: 0, behind: 0, changed: [] };
  const parts = out.split('\0');
  for (let at = 0; at < parts.length; at++) {
    const part = parts[at];
    if (part.startsWith('# branch.oid ')) {
      read.head = part.slice(13) === '(initial)' ? '' : part.slice(13);
    } else if (part.startsWith('# branch.head ')) {
      read.branch = part.slice(14) === '(detached)' ? '' : part.slice(14);
    } else if (part.startsWith('# branch.upstream ')) {
      read.upstream = part.slice(18);
    } else if (part.startsWith('# branch.ab ')) {
      const [, ahead, behind] = /^\+(\d+) -(\d+)$/.exec(part.slice(12)) ?? [];
      read.ahead = Number(ahead) || 0;
      read.behind = Number(behind) || 0;
    } else if (part.startsWith('? ')) {
      read.changed.push({ path: part.slice(2), state: ChangeState.UNVERSIONED });
    } else if (part.startsWith('1 ')) {
      /* 1 XY sub mH mI mW hH hI path: the path is what follows the eighth space, and may hold spaces itself */
      const fields = part.split(' ');
      read.changed.push({ path: fields.slice(8).join(' '), state: stateOf(fields[1]) });
    } else if (part.startsWith('2 ')) {
      /* 2 XY sub mH mI mW hH hI Xscore path, and where it was as the next part */
      const fields = part.split(' ');
      read.changed.push({ path: fields.slice(9).join(' '), state: ChangeState.RENAMED, previous: parts[++at] });
    } else if (part.startsWith('u ')) {
      /* u XY sub m1 m2 m3 mW h1 h2 h3 path */
      read.changed.push({ path: part.split(' ').slice(10).join(' '), state: ChangeState.CONFLICTED });
    }
  }
  return read;
}

const KINDS: Array<[prefix: string, kind: RefKind]> = [
  ['refs/heads/', RefKind.LOCAL],
  ['refs/remotes/', RefKind.REMOTE],
  ['refs/tags/', RefKind.TAG],
];
/* reads `for-each-ref` in the format of the table: a line for each branch and tag */
export function parseRefs(out: string): RefRead[] {
  const refs: RefRead[] = [];
  for (const line of out.split('\n')) {
    const [name, object, short, peeled, upstream = '', track = ''] = line.split('\0');
    const found = KINDS.find(([prefix]) => name?.startsWith(prefix));
    if (!found || !object) {
      continue;
    }
    const named = name.slice(found[0].length);
    /* the branch a remote has checked out is no branch of its own */
    if (found[1] === RefKind.REMOTE && (named.endsWith('/HEAD') || !named.includes('/'))) {
      continue;
    }
    /* a tag with a message names its commit */
    const full = peeled || object;
    refs.push({
      name: named,
      label: found[1] === RefKind.REMOTE ? named.slice(named.indexOf('/') + 1) : named,
      kind: found[1],
      hash: full.slice(0, short.length),
      full,
      upstream: found[1] === RefKind.LOCAL ? upstream : '',
      ahead: Number(/ahead (\d+)/.exec(track)?.[1] ?? 0),
      behind: Number(/behind (\d+)/.exec(track)?.[1] ?? 0),
    });
  }
  return refs;
}

/* reads `remote -v`: a line for the fetch address and one for the push address of each remote */
export function parseRemotes(out: string): RemoteRead[] {
  const remotes = new Map<string, RemoteRead>();
  for (const line of out.split('\n')) {
    const found = /^(\S+)\t(.*) \((fetch|push)\)$/.exec(line);
    if (!found) {
      continue;
    }
    const [, name, address, which] = found;
    const remote = remotes.get(name) ?? { name, address: '', pushAddress: '' };
    if (which === 'fetch') {
      remote.address = address;
    } else {
      remote.pushAddress = address;
    }
    remotes.set(name, remote);
  }
  return [...remotes.values()].map(remote => ({
    ...remote,
    pushAddress: remote.pushAddress === remote.address ? '' : remote.pushAddress,
  }));
}

/* reads a log in the format of the table: a commit ends with a NUL, and its fields have the unit separator between
   them */
export function parseCommits(out: string): CommitRead[] {
  const commits: CommitRead[] = [];
  for (const record of out.split('\0')) {
    const [hash, short, parents, author, email, at, committer, committed, ...message] = record
      .replace(/^\n+/, '')
      .split('\x1f');
    if (!hash || short === undefined) {
      continue;
    }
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
    const part = parts[at].trimStart();
    if (part.startsWith(CHANGES_START)) {
      const [hash, author, ...subject] = part.slice(1).split('\x1f');
      read.push({ hash, author, subject: subject.join('\x1f').trimEnd(), files: [] });
    } else if (part.startsWith(':')) {
      /* :mode mode object object letter, and the path as the next part */
      const [before, after, , blob, letter] = part.slice(1).split(' ');
      const path = parts[++at];
      const gone = letter.startsWith('D');
      if (path && (gone ? before : after) !== SUBMODULE) {
        read[read.length - 1]?.files.push({
          path,
          state: STATES[letter[0]] ?? ChangeState.MODIFIED,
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
    if (type === 'blob') {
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
      now = commits.get(named[1]);
      if (!now) {
        commits.set(named[1], (now = { hash: named[1], author: '', at: '', message: '' }));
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
    if (parts[at].startsWith('! ')) {
      ignored.push(parts[at].slice(2));
    } else if (parts[at].startsWith('2 ')) {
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
    const letter = parts[at][0];
    if (!letter) {
      continue;
    }
    if (letter === 'R' || letter === 'C') {
      const previous = parts[++at];
      files.push({ path: parts[++at], state: STATES[letter], ...(letter === 'R' ? { previous } : {}) });
    } else {
      files.push({ path: parts[++at], state: STATES[letter] ?? ChangeState.MODIFIED });
    }
  }
  return files;
}

/* ---- every question, by its row ---------------------------------------------------------------------------------- */

/* the first line of what git wrote */
const line = (out: string): string => out.split('\n')[0].trim();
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
      ? { hash: last[0], short: last[1], author: last[2], date: last[3], subject: last[4] }
      : null;
  },
  aheadBehind: ran => {
    const [ahead, behind] = line(ran.out).split(/\s+/).map(Number);
    return { ahead, behind };
  },
  where: ran => {
    const [top, own, common] = ran.out.split('\n');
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
      return found && !found[1].endsWith('/HEAD') ? [found[1]] : [];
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
    ...(Object.fromEntries((Object.keys(READ) as GitRow[]).map(name => [name, asked(name)])) as unknown as Git),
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
  return Object.fromEntries(ROWS.map(name => [name, asked(name)])) as unknown as Git;
}

/** The git of the computer. */
export const programGit: Git = answering();
referenceGit(programGit);
