/* The state of a root (FR-028, FR-036; research R11, R13): the repository a project's root folder is in, as git says it
   and as a terminal would be told the same. The branch or the commit that is checked out, the branch it follows and
   how far the two are apart, what the repository is in the middle of, its branches and tags, and the files of the
   project's root folder that are changed or that git does not track. Nothing outside that folder is read as a change
   of the project.

   What is read here is only read: the rows it runs take no lock and run nothing of the repository, so that a page
   that is open changes nothing git keeps. */
import { ignored, log } from '../../log';
import { watch as watchFolder } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { ChangeState, Operation, RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import { whenOf } from '../../storage/text';
import { TIMING, watch, type Timing, type Watcher } from '../../service/workspace/watch';
import { parseIgnored } from './ignore';
import { changesOf, gitMissing, GitRefused, gitTrace, gitWrites, runGit } from './run';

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
/* a remote of the repository: its name and its fetch address, and its push address where that is another (spec 106) */
export interface RemoteRead {
  name: string;
  address: string;
  pushAddress: string;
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
  remotes: RemoteRead[];
  changed: Changed[];
  /* what git ignores of the project's root folder, each from there: a file, or a folder as a whole with a / at its
     end */
  ignored: string[];
  /* why git cannot be asked, where it cannot */
  unavailable: string;
  /* why no git can be run on this computer, where that is why */
  gitMissing?: string;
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
  remotes: [],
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

/* reads `remote -v`: a line for the fetch address and one for the push address of each remote */
export function parseRemotes(out: string): RemoteRead[] {
  const remotes = new Map<string, RemoteRead>();
  for (const line of out.split('\n')) {
    const found = /^(\S+)\t(.*) \((fetch|push)\)$/.exec(line);
    if (!found) continue;
    const [, name, address, which] = found;
    const remote = remotes.get(name) ?? { name, address: '', pushAddress: '' };
    if (which === 'fetch') remote.address = address;
    else remote.pushAddress = address;
    remotes.set(name, remote);
  }
  return [...remotes.values()].map(remote => ({
    ...remote,
    pushAddress: remote.pushAddress === remote.address ? '' : remote.pushAddress,
  }));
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

/* What a root keeps of its repository from one read of its state to the next, so that git is started for what may
   have changed and for nothing else: a start of git is what a read costs, about 70 ms each on Windows (record of spec
   101, section 6). As an IDE does it: where the repository is does not change while it is one, the branches and tags
   are in files that say when they changed, and a commit keeps its message. */
export interface Kept {
  folders?: GitFolders;
  /* the branches and tags as git last said them, and what the files it keeps them in said then */
  refs?: RefRead[];
  refsMark?: string;
  /* the remotes as git last said them, and what the configuration files said then */
  remotes?: RemoteRead[];
  remotesMark?: string;
  /* the commit whose message was read, and that message */
  head?: string;
  lastMessage?: string;
  /* what git's own files said when the last read began (ownMarkOf) */
  ownMark?: string;
}
const forget = (kept: Kept): void => {
  for (const name of Object.keys(kept) as (keyof Kept)[]) delete kept[name];
};

/* how a file is now, without reading it: when it was written, how long it is and which file it is */
const aboutFile = async (file: string): Promise<string> => {
  const about = await stat(file).catch(() => null);
  return about ? `${about.mtimeMs} ${about.size} ${about.ino}` : '-';
};
/* What the files say that git keeps its branches and tags in: every branch and tag that has a file of its own with
   what it points at, the one file the others are packed into, and the configuration, which says what a branch
   follows. The same words mean the same branches and tags. A repository that keeps them as a reftable has no such
   files, and says nothing: git is asked every time. */
async function refsMarkOf(folders: GitFolders): Promise<string | undefined> {
  if (await stat(join(folders.common, 'reftable')).catch(() => null)) return undefined;
  const refs = join(folders.common, 'refs');
  const entries = await readdir(refs, { recursive: true, withFileTypes: true }).catch(() => []);
  const loose = await Promise.all(
    entries
      .filter(entry => entry.isFile() && !entry.name.endsWith('.lock'))
      .map(entry => join(entry.parentPath, entry.name))
      .sort()
      .map(async file => `${file.slice(refs.length)} ${(await readFile(file, 'utf8').catch(() => '-')).trim()}`),
  );
  const [packed, config, own] = await Promise.all([
    aboutFile(join(folders.common, 'packed-refs')),
    aboutFile(join(folders.common, 'config')),
    aboutFile(join(folders.own, 'config.worktree')),
  ]);
  return [packed, config, own, ...loose].join('\n');
}
/* What git's own files say of everything git does to a repository: what is checked out (HEAD), what it was told of
   the files (the index), what it is in the middle of, when the remotes were asked, and the branches and tags. The
   same words mean git did nothing since; a file of the project that changed is no file of git's own, and is not in
   them. Nothing where the branches and tags are in no files. */
export async function ownMarkOf(
  folders: GitFolders,
  refsMark?: Promise<string | undefined>,
): Promise<string | undefined> {
  const [refs, head, ...files] = await Promise.all([
    refsMark ?? refsMarkOf(folders),
    readFile(join(folders.own, 'HEAD'), 'utf8').catch(() => '-'),
    aboutFile(join(folders.own, 'index')),
    aboutFile(join(folders.common, 'FETCH_HEAD')),
    ...MIDDLE.map(([name]) => aboutFile(join(folders.own, name))),
  ]);
  return refs === undefined ? undefined : [head.trim(), ...files, refs].join('\n');
}
/* the branches and tags: as they were kept where the files say nothing changed, and from git where they do. What the
   files say is read before git is asked, so that a change in between is found the next time. */
async function refsOf(
  repository: string,
  kept: Kept | undefined,
  marked: Promise<string | undefined>,
): Promise<RefRead[]> {
  const mark = kept && (await marked);
  if (kept?.refs && mark !== undefined && mark === kept.refsMark) return kept.refs;
  const refs = parseRefs((await runGit(repository, 'refs')).out);
  if (kept) Object.assign(kept, { refs, refsMark: mark });
  return refs;
}

/* The remotes: as they were kept where the configuration did not change, and from git where it did (spec 106,
   research R4). A remote is in the configuration and nowhere else, so nothing else asks for them again. */
async function remotesOf(repository: string, kept: Kept | undefined, folders: GitFolders): Promise<RemoteRead[]> {
  const mark = kept
    ? (
        await Promise.all([aboutFile(join(folders.common, 'config')), aboutFile(join(folders.own, 'config.worktree'))])
      ).join(' ')
    : undefined;
  if (kept?.remotes && mark === kept.remotesMark) return kept.remotes;
  const remotes = parseRemotes((await runGit(repository, 'remotesWithAddresses')).out);
  if (kept) Object.assign(kept, { remotes, remotesMark: mark });
  return remotes;
}

/* The remotes of a repository that is not a project's root, such as one a link reads (spec 106, FR-010): kept as the
   remotes of a root are, so that git is asked again only where its configuration changed. None where the folder is
   in no repository. */
export async function remotesKept(repository: string, kept: Kept): Promise<RemoteRead[]> {
  kept.folders ??= (await foldersOf(repository).catch(() => null)) ?? undefined;
  if (!kept.folders) return [];
  return remotesOf(repository, kept, kept.folders).catch(() => []);
}

/* The state of the root a project's folder is: `root` is that folder from the repository's, with / between its
   folders, and empty where the two are one. A repository that cannot be asked says why, and has no state. Handed what
   was kept of the read before, it asks git only for what may be another by now, and says the same. */
export async function readRoot(repository: string, root: string, now = new Date(), kept?: Kept): Promise<RootRead> {
  const missing = await gitMissing();
  if (missing) return { ...unavailable(missing), gitMissing: missing };
  const known = kept?.folders;
  try {
    const folders = known ?? (await foldersOf(repository));
    if (!folders) {
      if (kept) forget(kept);
      return unavailable(NO_REPOSITORY);
    }
    /* what git's own files say is read before git is asked anything, so that what git does meanwhile is found */
    const refsMark = kept ? refsMarkOf(folders) : Promise.resolve(undefined);
    if (kept) Object.assign(kept, { folders, ownMark: await ownMarkOf(folders, refsMark) });
    /* one run says what changed and what is ignored: an entry of the one is no entry of the other */
    const [ran, refs, remotes, operation, fetched] = await Promise.all([
      runGit(repository, 'status', root),
      refsOf(repository, kept, refsMark),
      remotesOf(repository, kept, folders),
      operationOf(folders.own),
      fetchedOf(folders.common, now),
    ]);
    const status = parseStatus(ran.out);
    const ignored = parseIgnored(ran.out);
    /* the commit that is checked out, whatever it changed: its message is the last field of the one commit read */
    let lastMessage = '';
    if (status.head && kept?.head === status.head) lastMessage = kept.lastMessage ?? '';
    else if (status.head) {
      const last = (await runGit(repository, 'log', 1, 0, status.head, '')).out;
      lastMessage = last.slice(last.lastIndexOf('\x1f') + 1).replace(/[\0\n]+$/, '');
      if (kept) Object.assign(kept, { head: status.head, lastMessage });
    }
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
      remotes,
      changed,
      ignored: ignored.flatMap(path => within(path) || []),
      unavailable: '',
    };
  } catch (error) {
    if (!(error instanceof GitRefused)) throw error;
    if (kept) forget(kept);
    /* git refused where the repository was known to be: it may be no repository any more, which is asked */
    if (known) return readRoot(repository, root, now, kept);
    return error.missing ? { ...unavailable(error.words), gitMissing: error.words } : unavailable(error.words);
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
  /* the read that follows the one that is going on, for those who asked while it was */
  private following?: Promise<RootRead>;
  private telling = false;
  /* whether a difference the read that follows finds is told: who asked for it while this one went on said so */
  private tellingNext = false;
  private last?: string;
  private watched = false;
  private stopped = false;
  private settle?: ReturnType<typeof setTimeout>;
  private readonly stops: (() => void)[] = [];
  /* how many changes the program had made of the repository when a state began to be read */
  private readonly readAt = new WeakMap<RootRead, number>();
  /* how many things the program had had git do when the read that is going on began, where it was doing none */
  private beganAfter?: number;
  /* what is kept from one read to the next */
  private readonly kept: Kept = {};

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
    return this.following ?? this.running ?? this.current ?? this.refresh(false);
  }
  /* The state for what only reads and changes nothing: as it was last read where git's own files say that git did
     nothing since that read began, and read again where they say it did, as after a commit in a terminal. A file of
     the project that changed is said by whoever watches the project's files, who asks for a read (refresh). */
  async seen(): Promise<RootRead> {
    /* a read that is going on began before this was asked: whether git did something since it began is what git's
       files say once it is there, and several that ask meanwhile start nothing more */
    if (this.running) await this.running.catch(ignored('git/program/status'));
    if (!this.current || !(await this.unchanged())) return this.refresh();
    gitTrace?.('seen: git did nothing since the last read');
    return this.current;
  }
  /* The state after something the program had git do, for the command that had it done: the read that is going on
     where it began after git was done, or is followed by another, and a read of its own otherwise. The files a
     command touched ask for a read as well, a moment before the command does: the two are one start of git, where
     they were two one after the other. */
  settled(): Promise<RootRead> {
    const writes = gitWrites();
    if (this.following) return this.following;
    if (this.running && !writes.going && this.beganAfter === writes.begun) return this.running;
    return this.refresh(false);
  }
  /* whether git's own files say what they said when the last read began */
  private async unchanged(): Promise<boolean> {
    const { folders, ownMark } = this.kept;
    return !!folders && ownMark !== undefined && (await ownMarkOf(folders)) === ownMark;
  }
  /* Reads the state again. Several that ask while it is read are answered by one more read, which follows it: the
     read that is going on is there, and is told, as soon as git answered, and waits for nobody who asked later. On
     Windows, where git answers after a quarter of a second, the files a command wrote asked while the command's own
     read went on, and what the command did showed one read later than it was known. tell says whether a difference
     is told: a command that changed the repository tells of it itself, with the call that caused it. */
  refresh(tell = true): Promise<RootRead> {
    this.telling ||= tell;
    if (!this.running) return (this.running = this.read());
    this.tellingNext ||= tell;
    return (this.following ??= this.running.catch(ignored('git/program/status')).then(() => {
      this.following = undefined;
      this.telling ||= this.tellingNext;
      this.tellingNext = false;
      return (this.running = this.read());
    }));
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
      gitTrace?.('read begins');
      const writes = gitWrites();
      this.beganAfter = writes.going ? undefined : writes.begun;
      const at = changesOf(this.repository);
      const read = await readRoot(this.repository, this.root, new Date(), this.kept);
      this.readAt.set(read, at);
      const now = JSON.stringify(read);
      const differs = this.last !== undefined && now !== this.last;
      const tell = this.telling;
      this.last = now;
      this.telling = false;
      this.current = Promise.resolve(read);
      if (!this.watched && !read.unavailable) await this.watch();
      gitTrace?.(`read ends: ${differs ? 'another state' : 'the same state'}${differs && tell ? ', told' : ''}`);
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
      gitTrace?.('watcher settled');
      /* the watcher says a file of git's own was written, which git also does where it changes nothing, and which a
         command of the program did that read the state itself afterwards: git is asked where its files say more */
      void this.seen().catch(ignored('git/program/status'));
    }, SETTLE_MS);
    this.settle.unref?.();
  }
  /* Watches where git keeps its own: the folder itself, where HEAD, the index and what an operation leaves are
     replaced, and the folders of the branches and tags under it. The objects are not watched: nothing of the state
     is read from them alone. */
  private async watch(): Promise<void> {
    const folders = this.kept.folders ?? (await foldersOf(this.repository).catch(() => null));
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
          gitTrace?.(`watcher: ${name ?? '(no name)'}`);
          /* a lock is git in the middle of writing: what it writes is hinted when it is there */
          if (name === null || !String(name).endsWith('.lock')) this.hint();
        });
        watching.on('error', () => watching.close());
        this.stops.push(() => watching.close());
      } catch (error) {
        /* a folder that cannot be watched: the state is read again when a file of the project changes */
        log.debug('git/program/status', 'An error was let go', error);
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
