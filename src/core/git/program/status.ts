/* The state of a root (FR-028, FR-036; research R11, R13): the repository a project's root folder is in, as git says it
   and as a terminal would be told the same. The branch or the commit that is checked out, the branch it follows and
   how far the two are apart, what the repository is in the middle of, its branches and tags, and the files of the
   project's root folder that are changed or that git does not track. Nothing outside that folder is read as a change
   of the project.

   What is read here is only read: the rows it runs take no lock and run nothing of the repository, so that a page
   that is open changes nothing git keeps. */
import { gitCommand, knownVersion, onGitChanged, tooOld } from './executable';
import { git } from './answers';
import { GitRefused } from './run';
import type { RefRead, RemoteRead, RootRead } from '../../platform/git-state';
import { Operation } from '../../storage/gen/adp/storage/v1/git_pb';
import { isAbsolute, join, resolve } from 'node:path';
import { readdir, stat } from 'node:fs/promises';
import { whenOf } from '../../storage/text';
import { drop } from '../../platform/drop';
import { textOrder } from '../../platform/order';
import { inFolder, readText } from '../../files';
import { namesIn } from '../../platform/fields';
import { nth } from '../../platform/present';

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

export const NO_REPOSITORY = 'This folder is in no git repository.';
export const unavailable = (why: string): RootRead => ({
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
/* The operation of Git that is not finished yet. */
export async function operationOf(own: string): Promise<Operation> {
  for (const [name, operation] of MIDDLE) {
    if (await stat(join(own, name)).catch(() => null)) {
      return operation;
    }
  }
  return Operation.UNSPECIFIED;
}
/* when the remotes were last asked, in a few words: git writes down what it fetched each time */
export async function fetchedOf(common: string, now: Date): Promise<string> {
  const about = await stat(join(common, 'FETCH_HEAD')).catch(() => null);
  if (!about) {
    return 'Never fetched';
  }
  const when = whenOf(about.mtime, now);
  return 'Fetched ' + (/^(Today|Yesterday)/.test(when) ? nth(when, 0).toLowerCase() + when.slice(1) : when);
}

/* What a root keeps of its repository from one read of its state to the next, so that git is started for what may
   have changed and for nothing else: a start of git is what a read costs, about 70 ms each on Windows (record of spec
   101, section 6). As an IDE does it: where the repository is does not change while it is one, the branches and tags
   are in files that say when they changed, and a commit keeps its message. */
export interface Kept {
  folders?: GitFolders | undefined;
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
export const forget = (kept: Kept): void => {
  for (const name of namesIn(kept)) {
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
export async function refsMarkOf(folders: GitFolders): Promise<string | undefined> {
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
export async function refsOf(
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
export async function remotesOf(
  repository: string,
  kept: Kept | undefined,
  folders: GitFolders,
): Promise<RemoteRead[]> {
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
