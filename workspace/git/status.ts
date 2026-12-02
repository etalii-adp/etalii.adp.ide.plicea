/* The state of a root (FR-028, FR-036; research R11, R13): the repository a project's root folder is in, as git says it
   and as a terminal would be told the same. The branch or the commit that is checked out, the branch it follows and
   how far the two are apart, what the repository is in the middle of, its branches and tags, and the files of the
   project's root folder that are changed or that git does not track. Nothing outside that folder is read as a change
   of the project.

   What is read here is only read: the rows it runs take no lock and run nothing of the repository, so that a page
   that is open changes nothing git keeps. */
import { watch as watchFolder } from 'node:fs';
import { stat } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { ChangeState, Operation, RefKind } from '../../src/storage/gen/adp/storage/v1/git_pb';
import { whenOf } from '../../src/storage/text';
import { TIMING, watch, type Timing, type Watcher } from '../watch';
import { parseIgnored } from './ignore';
import { changesOf, gitMissing, GitRefused, runGit } from './run';

/* a file that is changed, by its path from the project's root folder */
export interface Changed {
  path: string;
  state: ChangeState;
  /* where a file that was renamed was, from the project's root folder */
  previous?: string;
}
export interface RefRead {
  name: string;
  label: string;
  kind: RefKind;
  /* the commit it points at, abbreviated and whole */
  hash: string;
  full: string;
  /* for a branch: the branch it follows, and how many commits each has that the other has not */
  upstream: string;
  ahead: number;
  behind: number;
}
export interface RootRead {
  /* the branch that is checked out, or the tag or the commit where none is */
  branch: string;
  detached: string;
  /* the commit that is checked out, whole; empty in a repository with no commit yet */
  head: string;
  /* the message of that commit, which an amended commit starts from */
  lastMessage: string;
  upstream: string;
  ahead: number;
  behind: number;
  operation: Operation;
  fetched: string;
  refs: RefRead[];
  changed: Changed[];
  /* what git ignores of the project's root folder, each from there: a file, or a folder as a whole with a / at its
     end */
  ignored: string[];
  /* why git cannot be asked, where it cannot */
  unavailable: string;
}
/* where git keeps its own of a clone, and of every clone of the repository */
export interface GitFolders {
  top: string;
  own: string;
  common: string;
}

const NO_REPOSITORY = 'This folder is in no git repository.';
const unavailable = (why: string): RootRead => ({
  branch: '',
  detached: '',
  head: '',
  lastMessage: '',
  upstream: '',
  ahead: 0,
  behind: 0,
  operation: Operation.UNSPECIFIED,
  fetched: '',
  refs: [],
  changed: [],
  ignored: [],
  unavailable: why,
});

/* ---- what git says, read ----------------------------------------------------------------------------------------- */

/* The state of one entry of `status --porcelain=v2`, by its two letters: what is staged, then what is in the folder. A
   file that is gone is deleted whatever was staged of it; one that git was told of and has no commit of is added. */
function stateOf(xy: string): ChangeState {
  if (xy.includes('D')) return ChangeState.DELETED;
  if (xy.includes('A')) return ChangeState.ADDED;
  if (xy.includes('R') || xy.includes('C')) return ChangeState.RENAMED;
  return ChangeState.MODIFIED;
}
export interface StatusRead {
  head: string;
  /* empty where no branch is checked out */
  branch: string;
  upstream: string;
  ahead: number;
  behind: number;
  /* every change by its path from the repository's folder */
  changed: Changed[];
}
/* reads `status --porcelain=v2 -z --branch`: its headers, and an entry for every file, each ended by a NUL */
export function parseStatus(out: string): StatusRead {
  const read: StatusRead = { head: '', branch: '', upstream: '', ahead: 0, behind: 0, changed: [] };
  const parts = out.split('\0');
  for (let at = 0; at < parts.length; at++) {
    const part = parts[at];
    if (part.startsWith('# branch.oid ')) read.head = part.slice(13) === '(initial)' ? '' : part.slice(13);
    else if (part.startsWith('# branch.head ')) read.branch = part.slice(14) === '(detached)' ? '' : part.slice(14);
    else if (part.startsWith('# branch.upstream ')) read.upstream = part.slice(18);
    else if (part.startsWith('# branch.ab ')) {
      const [, ahead, behind] = /^\+(\d+) -(\d+)$/.exec(part.slice(12)) ?? [];
      read.ahead = Number(ahead) || 0;
      read.behind = Number(behind) || 0;
    } else if (part.startsWith('? ')) read.changed.push({ path: part.slice(2), state: ChangeState.UNVERSIONED });
    else if (part.startsWith('1 ')) {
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

const KINDS: [prefix: string, kind: RefKind][] = [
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
    if (!found || !object) continue;
    const named = name.slice(found[0].length);
    /* the branch a remote has checked out is no branch of its own */
    if (found[1] === RefKind.REMOTE && (named.endsWith('/HEAD') || !named.includes('/'))) continue;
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

/* ---- the repository ---------------------------------------------------------------------------------------------- */

/* the folders of the repository a folder is in; null where it is in none */
export async function foldersOf(folder: string): Promise<GitFolders | null> {
  const ran = await runGit(folder, 'where').catch((error: unknown) => {
    if (error instanceof GitRefused && !error.missing) return null;
    throw error;
  });
  if (!ran) return null;
  const [top, own, common] = ran.out.split('\n');
  return {
    top: resolve(top),
    own: resolve(own),
    common: isAbsolute(common) ? resolve(common) : resolve(folder, common),
  };
}

/* what git keeps in its own folder while it is in the middle of something, and what that is */
const MIDDLE: [name: string, operation: Operation][] = [
  ['rebase-merge', Operation.REBASE],
  ['rebase-apply', Operation.REBASE],
  ['MERGE_HEAD', Operation.MERGE],
  ['CHERRY_PICK_HEAD', Operation.CHERRY_PICK],
  ['REVERT_HEAD', Operation.REVERT],
];
async function operationOf(own: string): Promise<Operation> {
  for (const [name, operation] of MIDDLE) if (await stat(join(own, name)).catch(() => null)) return operation;
  return Operation.UNSPECIFIED;
}
/* when the remotes were last asked, in a few words: git writes down what it fetched each time */
async function fetchedOf(common: string, now: Date): Promise<string> {
  const about = await stat(join(common, 'FETCH_HEAD')).catch(() => null);
  if (!about) return 'Never fetched';
  const when = whenOf(about.mtime, now);
  return 'Fetched ' + (/^(Today|Yesterday)/.test(when) ? when[0].toLowerCase() + when.slice(1) : when);
}

/* The state of the root a project's folder is: `root` is that folder from the repository's, with / between its
   folders, and empty where the two are one. A repository that cannot be asked says why, and has no state. */
export async function readRoot(repository: string, root: string, now = new Date()): Promise<RootRead> {
  const missing = await gitMissing();
  if (missing) return unavailable(missing);
  try {
    const folders = await foldersOf(repository);
    if (!folders) return unavailable(NO_REPOSITORY);
    const [status, ignored, refs, operation, fetched] = await Promise.all([
      runGit(repository, 'status', root).then(ran => parseStatus(ran.out)),
      runGit(repository, 'ignored', root).then(ran => parseIgnored(ran.out)),
      runGit(repository, 'refs').then(ran => parseRefs(ran.out)),
      operationOf(folders.own),
      fetchedOf(folders.common, now),
    ]);
    /* the commit that is checked out, whatever it changed: its message is the last field of the one commit read */
    const last = status.head ? (await runGit(repository, 'log', 1, 0, status.head, '')).out : '';
    const lastMessage = last.slice(last.lastIndexOf('\x1f') + 1).replace(/[\0\n]+$/, '');
    const inside = root ? root + '/' : '';
    const within = (path: string | undefined): string | undefined =>
      path?.startsWith(inside) ? path.slice(inside.length) : undefined;
    const changed = status.changed.flatMap((change): Changed[] => {
      const path = within(change.path);
      if (path === undefined) return [];
      /* where it was, where that is in the project: git names no place outside the folder it was asked of */
      const previous = within(change.previous);
      return [{ path, state: change.state, ...(previous === undefined ? {} : { previous }) }];
    });
    /* where no branch is checked out: the tag the commit carries, or the commit as git abbreviates it */
    const tag = refs.find(ref => ref.kind === RefKind.TAG && ref.full === status.head);
    return {
      branch: status.branch,
      detached: status.branch ? '' : (tag?.name ?? status.head.slice(0, 7)),
      head: status.head,
      lastMessage,
      upstream: status.upstream,
      ahead: status.ahead,
      behind: status.behind,
      operation,
      fetched,
      refs,
      changed,
      ignored: ignored.flatMap(path => within(path) || []),
      unavailable: '',
    };
  } catch (error) {
    if (error instanceof GitRefused) return unavailable(error.words);
    throw error;
  }
}

/* ---- the state as it is now, with git's own folder watched --------------------------------------------------------- */

/* how long after the last hint git is asked again */
const SETTLE_MS = 100;

/* The state of a project's root, read when it is asked for first and again whenever something says it may be another:
   a file of the project that changed, a command of the program, and git's own folder, which is watched, so that what
   git did in a terminal shows (research R11). `told` is called when what was read differs from what was read before. */
export class WatchedRoot {
  private current?: Promise<RootRead>;
  private running?: Promise<RootRead>;
  private stale = false;
  private telling = false;
  private last?: string;
  private watched = false;
  private stopped = false;
  private settle?: ReturnType<typeof setTimeout>;
  private readonly stops: (() => void)[] = [];
  /* how many changes the program had made of the repository when a state began to be read */
  private readonly readAt = new WeakMap<RootRead, number>();

  constructor(
    readonly repository: string,
    /* the project's root folder from the repository's, with / between its folders; empty where the two are one */
    readonly root: string,
    private readonly told: () => void,
    private readonly timing: Timing = TIMING,
    private readonly watcher?: Watcher,
  ) {}

  /* the state as it was last read, or as it is read at this moment: something said it may be another, and what was
     read before that is not told as the state any more; read now where it never was */
  state(): Promise<RootRead> {
    return this.running ?? this.current ?? this.refresh(false);
  }
  /* Reads the state again. Several that ask while it is read are answered by one more read. tell says whether a
     difference is told: a command that changed the repository tells of it itself, with the call that caused it. */
  refresh(tell = true): Promise<RootRead> {
    this.stale = true;
    this.telling ||= tell;
    return (this.running ??= this.read());
  }
  /* Whether a state is of this moment as far as the program knows: it is in the middle of no change of its own, and
     began or ended none since the state began to be read. Only such a state says that a file is no longer changed;
     one that was read before the program brought a change back would say it of a file that is changed again by
     now. */
  isNow(state: RootRead): boolean {
    const now = changesOf(this.repository);
    return now % 2 === 0 && this.readAt.get(state) === now;
  }
  private async read(): Promise<RootRead> {
    try {
      let read: RootRead;
      do {
        this.stale = false;
        const at = changesOf(this.repository);
        read = await readRoot(this.repository, this.root);
        this.readAt.set(read, at);
      } while (this.stale);
      const now = JSON.stringify(read);
      const differs = this.last !== undefined && now !== this.last;
      const tell = this.telling;
      this.last = now;
      this.telling = false;
      this.current = Promise.resolve(read);
      if (!this.watched && !read.unavailable) await this.watch();
      if (differs && tell && !this.stopped) this.told();
      return read;
    } finally {
      this.running = undefined;
    }
  }
  /* something of git's own changed: asked again a moment after the last of it */
  private hint(): void {
    if (this.stopped) return;
    if (this.settle !== undefined) clearTimeout(this.settle);
    this.settle = setTimeout(() => {
      this.settle = undefined;
      void this.refresh().catch(() => undefined);
    }, SETTLE_MS);
    this.settle.unref?.();
  }
  /* Watches where git keeps its own: the folder itself, where HEAD, the index and what an operation leaves are
     replaced, and the folders of the branches and tags under it. The objects are not watched: nothing of the state
     is read from them alone. */
  private async watch(): Promise<void> {
    const folders = await foldersOf(this.repository).catch(() => null);
    if (!folders || this.stopped) return;
    this.watched = true;
    for (const folder of new Set([folders.own, folders.common])) {
      /* a test hands in how a folder is watched, and is told nothing it did not say itself */
      if (this.watcher) {
        this.stops.push(
          this.watcher(
            folder,
            () => this.hint(),
            () => undefined,
          ),
        );
        continue;
      }
      try {
        const watching = watchFolder(folder, { persistent: false }, (_event, name) => {
          /* a lock is git in the middle of writing: what it writes is hinted when it is there */
          if (name === null || !String(name).endsWith('.lock')) this.hint();
        });
        watching.on('error', () => watching.close());
        this.stops.push(() => watching.close());
      } catch {
        /* a folder that cannot be watched: the state is read again when a file of the project changes */
      }
    }
    this.stops.push(
      watch(join(folders.common, 'refs'), { changed: () => this.hint(), held: () => ['.'] }, this.timing, this.watcher),
    );
  }
  stop(): void {
    this.stopped = true;
    if (this.settle !== undefined) clearTimeout(this.settle);
    for (const stop of this.stops.splice(0)) stop();
  }
}
