/* The state of a root (FR-028, FR-036; research R11, R13): the repository a project's root folder is in, as git says it
   and as a terminal would be told the same. The branch or the commit that is checked out, the branch it follows and
   how far the two are apart, what the repository is in the middle of, its branches and tags, and the files of the
   project's root folder that are changed or that git does not track. Nothing outside that folder is read as a change
   of the project.

   What is read here is only read: the rows it runs take no lock and run nothing of the repository, so that a page
   that is open changes nothing git keeps. */
import { ignored, log } from '../../log';
import { watch as watchFolder } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { inFolder, readText } from '../../files';
import { ChangeState, Operation, RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import { whenOf } from '../../storage/text';
import { gitHost, type GitTiming, type GitWatcher } from '../port';
import { changesOf, GitRefused, gitTrace, gitWrites } from './run';
import { gitCommand, knownVersion, onGitChanged, tooOld } from './executable';
import { git } from './answers';
import { withMoves } from './moves';
import type { Changed, GitRoot, RefRead, RemoteRead, RootRead } from '../../platform/git-state';
import { textOrder } from '../../platform/order';
import { inProject, rootIn, type Under, type Within } from './within';
import { drop } from '../../platform/drop';

/* ---- which git --------------------------------------------------------------------------------------------------- */

let asked: { at: number; why: Promise<string> } | undefined;
/* a git that is run from now on is asked anew */
onGitChanged(() => {
  asked = undefined;
});
/* Why git cannot be asked, in words for the git views; empty where it can. It is looked at again after a minute, so
   that a git that was installed meanwhile is found without starting the program again. A git whose version is known is
   not run for it. */
export function gitMissing(now = Date.now()): Promise<string> {
  if (asked && now - asked.at < 60_000) {
    return asked.why;
  }
  const why = knownVersion(gitCommand())
    .then(version => version ?? git().version(process.cwd()))
    .then(tooOld, (error: unknown) => (error instanceof GitRefused ? error.words : String(error)));
  asked = { at: now, why };
  return why;
}

export type { StatusRead } from '../port';
export type { Changed, RefRead, RemoteRead } from '../../platform/git-state';

/* what git says of a project's root folder (port.ts) */
export type { RootRead } from '../../platform/git-state';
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

/* ---- the repository ---------------------------------------------------------------------------------------------- */

/* the folders of the repository a folder is in; null where it is in none */
export async function foldersOf(folder: string): Promise<GitFolders | null> {
  const where = await git()
    .where(folder)
    .catch((error: unknown) => {
      if (error instanceof GitRefused && !error.missing) {
        return null;
      }
      throw error;
    });
  if (!where) {
    return null;
  }
  const { top, own, common } = where;
  return {
    top: resolve(top),
    own: resolve(own),
    common: isAbsolute(common) ? resolve(common) : resolve(folder, common),
  };
}

/* what git keeps in its own folder while it is in the middle of something, and what that is */
const MIDDLE: Array<[name: string, operation: Operation]> = [
  ['rebase-merge', Operation.REBASE],
  ['rebase-apply', Operation.REBASE],
  ['MERGE_HEAD', Operation.MERGE],
  ['CHERRY_PICK_HEAD', Operation.CHERRY_PICK],
  ['REVERT_HEAD', Operation.REVERT],
];
async function operationOf(own: string): Promise<Operation> {
  for (const [name, operation] of MIDDLE) {
    if (await stat(join(own, name)).catch(() => null)) {
      return operation;
    }
  }
  return Operation.UNSPECIFIED;
}
/* when the remotes were last asked, in a few words: git writes down what it fetched each time */
async function fetchedOf(common: string, now: Date): Promise<string> {
  const about = await stat(join(common, 'FETCH_HEAD')).catch(() => null);
  if (!about) {
    return 'Never fetched';
  }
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
  for (const name of Object.keys(kept) as Array<keyof Kept>) {
    drop(kept, name);
  }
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
  if (await stat(join(folders.common, 'reftable')).catch(() => null)) {
    return undefined;
  }
  const refs = join(folders.common, 'refs');
  const entries = await readdir(refs, { recursive: true, withFileTypes: true }).catch(() => []);
  const loose = await Promise.all(
    entries
      .filter(entry => entry.isFile() && !entry.name.endsWith('.lock'))
      .map(entry => join(entry.parentPath, entry.name))
      .sort(textOrder)
      .map(async file => `${file.slice(refs.length)} ${(await readText(file).catch(() => '-')).trim()}`),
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
    readText(inFolder(folders.own, 'HEAD')).catch(() => '-'),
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
  if (kept?.refs && mark !== undefined && mark === kept.refsMark) {
    return kept.refs;
  }
  const refs = await git().refs(repository);
  if (kept) {
    Object.assign(kept, { refs, refsMark: mark });
  }
  return refs;
}

/* The branches and tags of a clone the program keeps for links, kept as those of a root are: several links that read
   one clone, and one that is read again, ask git once for as long as the clone's own files say the same. The clone has
   its .git folder in it, so git is not asked where that is. */
export function cloneRefs(clone: string, kept: Kept): Promise<RefRead[]> {
  const own = join(clone, '.git');
  return refsOf(clone, kept, refsMarkOf({ top: clone, own, common: own }));
}

/* The remotes: as they were kept where the configuration did not change, and from git where it did (spec 106,
   research R4). A remote is in the configuration and nowhere else, so nothing else asks for them again. */
async function remotesOf(repository: string, kept: Kept | undefined, folders: GitFolders): Promise<RemoteRead[]> {
  const mark = kept
    ? (
        await Promise.all([aboutFile(join(folders.common, 'config')), aboutFile(join(folders.own, 'config.worktree'))])
      ).join(' ')
    : undefined;
  if (kept?.remotes && mark === kept.remotesMark) {
    return kept.remotes;
  }
  const remotes = await git().remotesWithAddresses(repository);
  if (kept) {
    Object.assign(kept, { remotes, remotesMark: mark });
  }
  return remotes;
}

/* The remotes of a repository that is not a project's root, such as one a link reads (spec 106, FR-010): kept as the
   remotes of a root are, so that git is asked again only where its configuration changed. None where the folder is
   in no repository. */
export async function remotesKept(repository: string, kept: Kept): Promise<RemoteRead[]> {
  kept.folders ??= (await foldersOf(repository).catch(() => null)) ?? undefined;
  if (!kept.folders) {
    return [];
  }
  return remotesOf(repository, kept, kept.folders).catch(() => []);
}

/* The state of the root a project's folder is: `root` is that folder from the repository's, with / between its
   folders, and empty where the two are one. A repository that cannot be asked says why, and has no state. Handed what
   was kept of the read before, it asks git only for what may be another by now, and says the same. */
export async function readRoot(repository: string, root: Within, now = new Date(), kept?: Kept): Promise<RootRead> {
  const missing = await gitMissing();
  if (missing) {
    return { ...unavailable(missing), gitMissing: missing };
  }
  const known = kept?.folders;
  try {
    const folders = known ?? (await foldersOf(repository));
    if (!folders) {
      if (kept) {
        forget(kept);
      }
      return unavailable(NO_REPOSITORY);
    }
    /* what git's own files say is read before git is asked anything, so that what git does meanwhile is found */
    const refsMark = kept ? refsMarkOf(folders) : Promise.resolve(undefined);
    if (kept) {
      Object.assign(kept, { folders, ownMark: await ownMarkOf(folders, refsMark) });
    }
    /* one run says what changed and what is ignored: an entry of the one is no entry of the other */
    const [status, refs, remotes, operation, fetched] = await Promise.all([
      git().status(repository, rootIn(root)),
      refsOf(repository, kept, refsMark),
      remotesOf(repository, kept, folders),
      operationOf(folders.own),
      fetchedOf(folders.common, now),
    ]);
    const { ignored } = status;
    /* the commit that is checked out, whatever it changed: its message is the last field of the one commit read */
    let lastMessage = '';
    if (status.head && kept?.head === status.head) {
      lastMessage = kept.lastMessage ?? '';
    } else if (status.head) {
      lastMessage = (await git().log(repository, 1, 0, status.head, ''))[0]?.message ?? '';
      if (kept) {
        Object.assign(kept, { head: status.head, lastMessage });
      }
    }
    const within = inProject(root);
    const said = status.changed.flatMap((change): Changed[] => {
      const path = within(change.path);
      if (path === undefined) {
        return [];
      }
      /* where it was, where that is in the project: git names no place outside the folder it was asked of */
      const previous = within(change.previous);
      return [{ path, state: change.state, ...(previous === undefined ? {} : { previous }) }];
    });
    /* a file that is gone and one that is new that are the same file are one that was renamed or moved */
    const changed = await withMoves(repository, root, status.head, said);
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
    if (!(error instanceof GitRefused)) {
      throw error;
    }
    if (kept) {
      forget(kept);
    }
    /* git refused where the repository was known to be: it may be no repository any more, which is asked */
    if (known) {
      return readRoot(repository, root, now, kept);
    }
    return error.missing ? { ...unavailable(error.words), gitMissing: error.words } : unavailable(error.words);
  }
}

/* ---- the state as it is now, with git's own folder watched --------------------------------------------------------- */

/* how long after the last hint git is asked again */
const SETTLE_MS = 100;

/* The state of a project's root, read when it is asked for first and again whenever something says it may be another:
   a file of the project that changed, a command of the program, and git's own folder, which is watched, so that what
   git did in a terminal shows (research R11). `told` is called when what was read differs from what was read before. */
export class WatchedRoot implements GitRoot {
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
  private readonly stops: Array<() => void> = [];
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
    private readonly timing: GitTiming = gitHost().timing,
    private readonly watcher?: GitWatcher,
    /* where that folder is from the project's root folder: at the link that leads to it, for one of another
       repository */
    readonly at = '',
  ) {}

  get within(): Under {
    return { root: this.root, at: this.at };
  }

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
    if (this.running) {
      await this.running.catch(ignored('git/program/status'));
    }
    if (!this.current || !(await this.unchanged())) {
      return this.refresh();
    }
    gitTrace?.('seen: git did nothing since the last read');
    return this.current;
  }
  /* The state after something the program had git do, for the command that had it done: the read that is going on
     where it began after git was done, or is followed by another, and a read of its own otherwise. The files a
     command touched ask for a read as well, a moment before the command does: the two are one start of git, where
     they were two one after the other. */
  settled(): Promise<RootRead> {
    const writes = gitWrites();
    if (this.following) {
      return this.following;
    }
    if (this.running && !writes.going && this.beganAfter === writes.begun) {
      return this.running;
    }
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
    if (!this.running) {
      return (this.running = this.read());
    }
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
      const read = await readRoot(this.repository, this.within, new Date(), this.kept);
      this.readAt.set(read, at);
      const now = JSON.stringify(read);
      const differs = this.last !== undefined && now !== this.last;
      const tell = this.telling;
      this.last = now;
      this.telling = false;
      this.current = Promise.resolve(read);
      if (!this.watched && !read.unavailable) {
        await this.watch();
      }
      gitTrace?.(`read ends: ${differs ? 'another state' : 'the same state'}${differs && tell ? ', told' : ''}`);
      if (differs && tell && !this.stopped) {
        this.told();
      }
      return read;
    } finally {
      this.running = undefined;
    }
  }
  /* something of git's own changed: asked again a moment after the last of it */
  private hint(): void {
    if (this.stopped) {
      return;
    }
    if (this.settle !== undefined) {
      clearTimeout(this.settle);
    }
    this.settle = setTimeout(() => {
      this.settle = undefined;
      gitTrace?.('watcher settled');
      /* the watcher says a file of git's own was written, which git also does where it changes nothing, and which a
         command of the program did that read the state itself afterwards: git is asked where its files say more */
      void this.seen().catch(ignored('git/program/status'));
    }, SETTLE_MS);
    /* a timer in the browser, where this runs too, has no unref */
    (this.settle as { unref?: () => void }).unref?.();
  }
  /* Watches where git keeps its own: the folder itself, where HEAD, the index and what an operation leaves are
     replaced, and the folders of the branches and tags under it. The objects are not watched: nothing of the state
     is read from them alone. */
  private async watch(): Promise<void> {
    const folders = this.kept.folders ?? (await foldersOf(this.repository).catch(() => null));
    if (!folders || this.stopped) {
      return;
    }
    this.watched = true;
    for (const folder of new Set([folders.own, folders.common])) {
      /* a test hands in how a folder is watched, and is told nothing it did not say itself */
      if (this.watcher) {
        this.stops.push(
          this.watcher(
            folder,
            () => {
              this.hint();
            },
            () => undefined,
          ),
        );
        continue;
      }
      try {
        const watching = watchFolder(folder, { persistent: false }, (_event, name) => {
          gitTrace?.(`watcher: ${name ?? '(no name)'}`);
          /* a lock is git in the middle of writing: what it writes is hinted when it is there */
          if (name === null || !String(name).endsWith('.lock')) {
            this.hint();
          }
        });
        watching.on('error', () => watching.close());
        this.stops.push(() => watching.close());
      } catch (error) {
        /* a folder that cannot be watched: the state is read again when a file of the project changes */
        log.debug('git/program/status', 'An error was let go', error);
      }
    }
    this.stops.push(
      gitHost().watch(
        join(folders.common, 'refs'),
        {
          changed: () => {
            this.hint();
          },
          held: () => ['.'],
        },
        this.timing,
        this.watcher,
      ),
    );
  }
  stop(): void {
    this.stopped = true;
    if (this.settle !== undefined) {
      clearTimeout(this.settle);
    }
    for (const stop of this.stops.splice(0)) {
      stop();
    }
  }
}

/* the files git says are in conflict, each from the project's root folder */
export const conflictedIn = (state: RootRead): string[] =>
  state.changed
    .filter(change => change.state === ChangeState.CONFLICTED)
    .map(change => change.path)
    .sort(textOrder);
