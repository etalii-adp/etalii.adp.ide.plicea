/* Watches a repository, and says when its state is another. */
import { type Under, type Within, inProject, rootIn } from '../within';
import {
  type Kept,
  NO_REPOSITORY,
  fetchedOf,
  foldersOf,
  forget,
  gitMissing,
  operationOf,
  ownMarkOf,
  refsMarkOf,
  refsOf,
  remotesOf,
  unavailable,
} from '../status';
import type { Changed, GitRoot, RootRead } from '../../../platform/git-state';
import { git } from '../answers';
import { withMoves } from '../changes/moves';
import { ChangeState, RefKind } from '../../../storage/gen/adp/storage/v1/git_pb';
import { GitRefused, changesOf, gitTrace, gitWrites } from '../run';
import { type GitTiming, type GitWatcher, gitHost } from '../../port';
import { ignored, log } from '../../../log';
import { join } from 'node:path';
import { textOrder } from '../../../platform/texts/order';
import { nonEmpty } from '../../../platform/present';
import { watch as watchFolder } from '../../../files';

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
      ignored: ignored.flatMap(path => nonEmpty(within(path)) ?? []),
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
  private running?: Promise<RootRead> | undefined;
  /* the read that follows the one that is going on, for those who asked while it was */
  private following?: Promise<RootRead> | undefined;
  private telling = false;
  /* whether a difference the read that follows finds is told: who asked for it while this one went on said so */
  private tellingNext = false;
  private last?: string;
  private watched = false;
  private stopped = false;
  private settle?: ReturnType<typeof setTimeout> | undefined;
  private readonly stops: Array<() => void> = [];
  /* how many changes the program had made of the repository when a state began to be read */
  private readonly readAt = new WeakMap<RootRead, number>();
  /* how many things the program had had git do when the read that is going on began, where it was doing none */
  private beganAfter?: number | undefined;
  /* what is kept from one read to the next */
  private readonly kept: Kept = {};

  readonly repository: string;
  /* the project's root folder from the repository's, with / between its folders; empty where the two are one */
  readonly root: string;
  private readonly told: () => void;
  private readonly timing: GitTiming;
  private readonly watcher?: GitWatcher | undefined;
  /* where that folder is from the project's root folder: at the link that leads to it, for one of another
     repository */
  readonly at: string;

  constructor(
    repository: string,
    root: string,
    told: () => void,
    timing: GitTiming = gitHost().timing,
    watcher?: GitWatcher,
    at = '',
  ) {
    this.repository = repository;
    this.root = root;
    this.told = told;
    this.timing = timing;
    this.watcher = watcher;
    this.at = at;
  }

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
    const folders = this.kept.folders ?? (await foldersOf(this.repository).catch(ignored('git/program/watched-root')));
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
        watching.on('error', () => {
          watching.close();
        });
        this.stops.push(() => {
          watching.close();
        });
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
          read: () => ['.'],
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
