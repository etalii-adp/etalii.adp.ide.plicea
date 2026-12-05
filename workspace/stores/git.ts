/* Git, as the program answers it (FR-027 to FR-037; contracts/storage-contract.md, "Git"): the state of the repository
   the project's root folder is in, read from git itself, the changelists and the recent messages of who asks, and
   committing and rolling back the files that are named. What a terminal's git did shows by itself: git's own folder
   is watched. A file is named by the element it is of and its path there, as the page lists it; here it is a path of
   the project's root folder, and nothing outside that folder can be named. */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { MessageInitShape, MessageShape } from '@bufbuild/protobuf';
import { methodName, Refused } from '../../src/storage/backend';
import type { Call } from '../../src/storage/backends/common/server/core';
import {
  ChangeState,
  Git,
  GitSnapshotSchema,
  Operation,
  RefKind,
  UpdateHow,
  type ChangedFileSchema,
  type FileRef,
  type CommitFileSchema,
  type GitCommitSchema,
  type IgnoredFileSchema,
  type LogRequestSchema,
  type LogPartSchema,
  type UpdateInfoSchema,
} from '../../src/storage/gen/adp/storage/v1/git_pb';
import { newShortGuid } from '../../src/storage/ids';
import { IGNORE_FILE } from '../../src/storage/disk/root-files';
import { PREVIEW_FILE, SETTINGS_FILE, USER_SETTINGS_FILE } from '../../src/storage/rules';
import { IN_THE_WAY, RECENT_BRANCHES, REJECTED } from '../../src/storage/changes';
import { inFull, plural } from '../../src/storage/text';
import type { Account } from '../accounts';
import {
  checkout,
  compare,
  createBranch,
  deleteBranch,
  destinationOf,
  giveUp,
  inTheWay,
  notMerged,
  renameBranch,
} from '../git/branches';
import {
  add,
  checkedOut,
  committedWith,
  KeptLists,
  listOf,
  move,
  prune,
  remove,
  rename,
  setActive,
  type Lists,
} from '../git/changelists';
import { add as addToGit, commit, rollback } from '../git/commit';
import { accept, conflictOf, going, resolve, sidesIn } from '../git/conflicts';
import { annotate, diffOf, historyOf, type DiffRead, type Side } from '../git/file';
import { added, ignoredIn, lineOf, removed } from '../git/ignore';
import { cherryPick, logOfRoots, logPart, modeOf, readCommit, reset, revert } from '../git/log';
import { GitRefused, path as inside } from '../git/run';
import { isProtected, missing, outgoing, push, targetOf, type Target } from '../git/push';
import { KeptShelf, shelve, shelvedOf, unshelve, type Shelved, type Unshelved } from '../git/shelf';
import type { Changed, RootRead } from '../git/status';
import {
  commitsOf,
  fetch,
  filesBetween,
  lostByReset,
  take,
  type CommitRead,
  type FileRead,
  type Taking,
} from '../git/update';
import { readOnly, type DiskProject, type Node } from '../project';
import { versionOf } from '../text';
import { carryOut, inTurn } from './history';
import type { Opened } from './opened';
import { accountOf, type Workspace } from './shared';
import { conflictedIn } from './status';

type Snapshot = MessageInitShape<typeof GitSnapshotSchema>;
type FileInit = MessageInitShape<typeof ChangedFileSchema>;
type UpdateInfo = MessageInitShape<typeof UpdateInfoSchema>;
type CommitInit = MessageInitShape<typeof GitCommitSchema>;
type CommitFileInit = MessageInitShape<typeof CommitFileSchema>;
type IgnoredInit = MessageInitShape<typeof IgnoredFileSchema>;

/* git refused: the message is git's own words */
export const BY_GIT = 'git';
/* how many characters of its hash a commit is named by beside a line */
const SHORT = 7;
/* the repository has no remote, and the branch that is checked out follows no branch of one */
export const NO_REMOTE = 'no-remote';
export const NO_UPSTREAM = 'no-upstream';
/* how an update takes in what the remote has, by what a page asks */
const TAKING: Partial<Record<UpdateHow, Taking>> = {
  [UpdateHow.MERGE]: 'merge',
  [UpdateHow.REBASE]: 'rebase',
  [UpdateHow.RESET]: 'reset',
};
/* what a repository is in the middle of, in words */
const MIDDLE: Partial<Record<Operation, string>> = {
  [Operation.MERGE]: 'a merge',
  [Operation.REBASE]: 'a rebase',
  [Operation.CHERRY_PICK]: 'a cherry-pick',
  [Operation.REVERT]: 'a revert',
};
/* what a repository is in the middle of, as what is continued or aborted is called */
const NAMED: Partial<Record<Operation, string>> = {
  [Operation.MERGE]: 'merge',
  [Operation.REBASE]: 'rebase',
  [Operation.CHERRY_PICK]: 'cherry-pick',
  [Operation.REVERT]: 'revert',
};
/* what a merge or a rebase that stopped at a conflict says: where it stopped, what concludes it, and where the changes
   that were set aside are */
function stoppedAt(how: 'merge' | 'rebase', branch: string, other: string, state: RootRead, shelved: string[]): string {
  const stopped = state.changed.filter(change => change.state === ChangeState.CONFLICTED).length;
  const where = stopped ? `a conflict in ${plural(stopped, 'file')}` : 'a conflict';
  return (
    (how === 'merge'
      ? `${other} was merged with ${where}. Resolve ${stopped === 1 ? 'it' : 'them'} and conclude the merge.`
      : `Rebasing ${branch} on ${other} stopped at ${where}. Resolve ${stopped === 1 ? 'it' : 'them'} and continue the rebase.`) +
    onShelf(shelved)
  );
}
/* where the changes that were set aside are, while what they were set aside for is not concluded */
const onShelf = (shelved: string[]): string =>
  shelved.length
    ? ` Your uncommitted changes are on the shelf as "${shelved.join('", "')}", and come back with "Unshelve…".`
    : '';
/* what a cherry-pick or a revert that did not conclude says: at a conflict where it stopped, and otherwise in git's
   own words, as for a commit whose change is here already */
function stoppedIn(
  how: 'cherry-pick' | 'revert',
  short: string,
  state: RootRead,
  shelved: string[],
  words: string,
): string {
  const stopped = state.changed.filter(change => change.state === ChangeState.CONFLICTED).length;
  const doing = how === 'cherry-pick' ? 'Cherry-picking' : 'Reverting';
  return (
    (stopped
      ? `${doing} ${short} stopped at a conflict in ${plural(stopped, 'file')}. Resolve ${stopped === 1 ? 'it' : 'them'} and continue the ${how}.`
      : `${doing} ${short} stopped: ${words}`) + onShelf(shelved)
  );
}
const pathsOf = (file: { path: string; previous?: string }): string[] => [
  file.path,
  ...(file.previous ? [file.previous] : []),
];
/* a commit as a page is told it: the first line of its message, and its parents abbreviated as itself */
const commitOf = (commit: CommitRead, files: CommitFileInit[] = []): CommitInit => ({
  hash: commit.short,
  fullHash: commit.hash,
  parents: commit.parents.map(parent => parent.slice(0, commit.short.length)),
  message: commit.message.split('\n', 1)[0],
  author: commit.author,
  authorEmail: commit.email,
  committer: commit.committer && commit.committer !== commit.author ? commit.committer : '',
  at: commit.at,
  files,
});
const NOBODY: Call = { id: '', user: '' };
/* a repository a link reads from a clone the program keeps: the link, and where it leads */
type LinkedRoot = ReturnType<DiskProject['linkedRoots']>[number];
/* what the branches of the remote of such a clone start with */
const CLONED_FROM = 'origin/';
/* sentences one after the other, as one message that ends as the others do: with no full stop */
const sentences = (said: readonly string[]): string =>
  said
    .filter(Boolean)
    .map(one => one.replace(/\.$/, ''))
    .join('. ');
/* names in a sentence: one, two with "and", and more with commas before it */
const listed = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');

/* the element a path is, or the nearest one it is in, as far as the levels were read */
function ownerOf(disk: DiskProject, path: string): Node {
  for (let at = path; at; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '') {
    const node = disk.at(at);
    if (node) return node;
  }
  return disk.root;
}
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
/* a file a commit changed as a page is told it: by its path from the project's root folder, with the item it is of */
const fileOf = (disk: DiskProject, file: FileRead): CommitFileInit => ({
  path: file.path,
  state: file.state,
  previousPath: file.previous ?? '',
  itemId: ownerOf(disk, file.path).id,
});
/* a path of the project's root folder as its owner names it: an element that is a file by its name, and a file in an
   element that is a folder by its path from there */
const inOwner = (owner: Node, path: string): string =>
  owner.path === path ? nameOf(path) : owner.path ? path.slice(owner.path.length + 1) : path;
/* What git ignores, as a page is told it: each under the element it is beside, by its path from there. A folder git
   ignores as a whole is said once, and a page takes what is in it as ignored too. What one person set for themselves
   is not said: a page knows that of every level. Neither is an element that is ignored itself, nor what a link
   brought, which is of another repository. */
function ignoredOf(disk: DiskProject, state: RootRead): IgnoredInit[] {
  const said: IgnoredInit[] = [];
  for (const entry of state.ignored) {
    const path = entry.replace(/\/$/, '');
    const name = nameOf(path);
    if (name === USER_SETTINGS_FILE || name === PREVIEW_FILE) continue;
    const owner = ownerOf(disk, path);
    if (owner.path === path || owner.linked || owner.via) continue;
    said.push({ ownerId: owner.id, path: inOwner(owner, path), ignored: true });
  }
  return said;
}
/* the path of the project's root folder a page names by an element and a path there */
function pathOf(disk: DiskProject, file: FileRef): string {
  const owner = disk.node(file.itemId);
  if (!owner) throw new Refused('gone', 'That file is of an item that is no longer there.');
  if (!owner.found.folder) return owner.path;
  return owner.path ? `${owner.path}/${file.path}` : file.path;
}

export function serveGit(workspace: Workspace): void {
  const { server } = workspace;
  const lists = new Map<string, KeptLists>();
  /* the changelists of the accounts of a project, each kept in the account's own folder of the data folder */
  const listsOf = (projectId: string): KeptLists => {
    let kept = lists.get(projectId);
    if (!kept)
      lists.set(
        projectId,
        (kept = new KeptLists(accountId =>
          join(workspace.folders.data, 'accounts', accountId, 'projects', projectId, 'changelists.yaml'),
        )),
      );
    return kept;
  };
  const shelves = new Map<string, KeptShelf>();
  /* the shelf of the accounts of a project, each kept in the account's own folder of the data folder as well */
  const shelfOf = (projectId: string): KeptShelf => {
    let kept = shelves.get(projectId);
    if (!kept)
      shelves.set(
        projectId,
        (kept = new KeptShelf(accountId => join(workspace.folders.data, 'accounts', accountId, 'projects', projectId))),
      );
    return kept;
  };

  /* What git says of a project as one account is told it, from the state and the account's changelists as they are.
     Nothing is waited for here, so what is told is of one moment, with the revision of that moment. */
  const built = (opened: Opened, account: Account, kept: Lists, state: RootRead): Snapshot => {
    const { disk } = opened;
    /* a file that is no longer changed is in no changelist; a state that was read before the program changed the
       repository does not say so, as what it brought back since is changed again and has its changelist */
    if (opened.git.isNow(state))
      prune(kept, new Set(state.changed.filter(file => file.state !== ChangeState.UNVERSIONED).map(file => file.path)));
    const groups = new Map<Node, FileInit[]>();
    const items = new Map<string, ChangeState>();
    for (const change of state.changed) {
      const owner = ownerOf(disk, change.path);
      const files = groups.get(owner) ?? [];
      groups.set(owner, files);
      files.push({
        path: inOwner(owner, change.path),
        state: change.state,
        changelist: change.state === ChangeState.UNVERSIONED ? '' : listOf(kept, change.path),
        previousPath: change.previous ?? '',
      });
      /* what the Explorer says of an item is the state of its own file: an element that is a file, and the settings
         of one that is a folder */
      if (owner.path === change.path || change.path === (owner.path ? `${owner.path}/` : '') + SETTINGS_FILE)
        items.set(owner.id, change.state);
    }
    return {
      revision: opened.revisions.git,
      people: [account.name],
      changelists: kept.changelists,
      recentMessages: kept.messages,
      items: [...items].map(([itemId, itemState]) => ({ itemId, state: itemState })),
      ignored: ignoredOf(disk, state),
      roots: [
        {
          branch: state.branch,
          detached: state.detached,
          upstream: state.upstream,
          ahead: state.ahead,
          behind: state.behind,
          operation: state.operation,
          fetched: state.fetched,
          unavailable: state.unavailable,
          lastMessage: state.lastMessage,
          refs: state.refs.map(ref => ({
            name: ref.name,
            label: ref.label,
            kind: ref.kind,
            hash: ref.hash,
            upstream: ref.upstream,
            ahead: ref.ahead,
            behind: ref.behind,
          })),
          recent: kept.branches
            .filter(
              branch =>
                branch !== state.branch && state.refs.some(ref => ref.kind === RefKind.LOCAL && ref.name === branch),
            )
            .slice(0, RECENT_BRANCHES),
          changes: [...groups]
            .sort(([a], [b]) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
            .map(([owner, files]) => ({ itemId: owner.id, files })),
        },
        /* each repository a link reads from a clone the program keeps is a root of its own, at the branch or the tag
           the link follows, and read-only (FR-041) */
        ...disk.linkedRoots().map(({ link, followed }) => ({
          id: link.id,
          name: link.found.name,
          branch: followed.tag ? '' : followed.ref,
          detached: followed.tag ? followed.ref : '',
          readOnly: true,
          refs: followed.heads.map(head => ({
            name: head.name,
            label: head.name,
            kind: head.tag ? RefKind.TAG : RefKind.LOCAL,
            hash: head.hash,
          })),
        })),
      ],
    };
  };
  /* The levels know the files git names. git says of a file a terminal made or deleted a moment ago before the
     watcher of the folder says so: such a file would be told under the folder it is in and then, a moment later,
     under the item it is, and a page that was asked something of it in between would name a file that is of another
     item by then. So the folders of the changed files that are no item, and of the deleted ones that still are one,
     are read again before anything is said, and the windows are told of the items first. Once for a file while it
     stays changed: a file of an element that is kept as a folder is no item at any time. One at a time for a
     project: whoever asks while a folder is read again for a file waits for that, and does not take the file, which
     is asked for already, for one the levels know. */
  const known = (opened: Opened): Promise<void> =>
    (opened.knowing = opened.knowing.catch(() => undefined).then(() => learnt(opened)));
  const learnt = async (opened: Opened): Promise<void> => {
    const { disk } = opened;
    await disk.levelsRead();
    const state = await opened.git.state();
    const before = opened.asked;
    const unknown = state.changed
      .filter(change => (change.state === ChangeState.DELETED) === !!disk.at(change.path) && !before.has(change.path))
      .map(change => change.path);
    opened.asked = new Set([...state.changed.map(change => change.path).filter(path => before.has(path)), ...unknown]);
    if (unknown.length) await workspace.opened.changed(disk.id, unknown, NOBODY, true);
  };
  /* The state is taken last, after everything else that is waited for: a state that was read while the levels were,
     and is another by now, would otherwise be told as the newest. */
  const snapshot = async (opened: Opened, account: Account): Promise<Snapshot> => {
    const [kept] = await Promise.all([listsOf(opened.disk.id).of(account.id), known(opened)]);
    return built(opened, account, kept, await opened.git.state());
  };
  /* Tells every window that has the project open what git says now, each as its account is told it. Two that tell at
     the same time tell in the order of what they tell: the revision goes up at the moment the state is taken, and
     what is told is built and sent without waiting for anything after it. */
  const tell = async (opened: Opened, call: Call = NOBODY): Promise<void> => {
    const { disk } = opened;
    const ids = new Set<string>();
    server.connections(connection => {
      if (connection.account && connection.holds(disk.id, disk.root.id)) ids.add(connection.account);
    });
    const accounts = [...ids].flatMap(id => workspace.accounts.byId(id) ?? []);
    const kept = new Map<string, Lists>();
    for (const account of accounts) kept.set(account.id, await listsOf(disk.id).of(account.id));
    await known(opened);
    const state = await opened.git.state();
    opened.revisions.git++;
    const told = new Map(accounts.map(account => [account.id, built(opened, account, kept.get(account.id)!, state)]));
    server.emit('Git', disk.id, opened.revisions.git, call, GitSnapshotSchema, connection =>
      connection.holds(disk.id, disk.root.id) ? (told.get(connection.account) ?? null) : null,
    );
    /* a file git has in conflict is an error of the project's files until git has it as resolved (FR-026) */
    const conflicted = conflictedIn(state);
    if (conflicted.join('\n') !== opened.conflicted.join('\n')) {
      opened.conflicted = conflicted;
      workspace.opened.tellStatus(opened, call);
    }
  };
  workspace.opened.gitChanged = opened => void tell(opened).catch(() => undefined);

  const project = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);
  /* the repository a link reads from the clone the program keeps, by the id of the link */
  const linkedRoot = async (opened: Opened, root: string): Promise<LinkedRoot> => {
    await opened.disk.levelsRead();
    const found = opened.disk.linkedRoots().find(one => one.link.id === root);
    if (!found) throw new Refused('unknown', 'That repository is not one of this project.');
    return found;
  };
  /* the linked repository a call names, and none where it names the project's own */
  const linkedBy = (opened: Opened, root: string): Promise<LinkedRoot | undefined> =>
    root ? linkedRoot(opened, root) : Promise.resolve(undefined);
  /* A call that changes a repository names the project's own: a linked one is read, and nothing in it is changed
     from here (FR-040, FR-041). */
  const own = async (opened: Opened, root: string): Promise<void> => {
    if (root) throw readOnly((await linkedRoot(opened, root)).link);
  };
  /* a file of a linked repository as a page is told it: under the link, with the item it is of */
  const fileUnder = (disk: DiskProject, link: Node, file: FileRead): CommitFileInit =>
    fileOf(disk, {
      ...file,
      path: `${link.path}/${file.path}`,
      previous: file.previous ? `${link.path}/${file.previous}` : undefined,
    });
  /* the path in a linked repository of a file a page names under the link, or of the link's folder for none */
  const inLinked = (linked: LinkedRoot, named: string): string => {
    const { link, followed } = linked;
    if (named && named !== link.path && !named.startsWith(link.path + '/'))
      throw new Refused('invalid', `That file is not of ${link.found.name}.`);
    return [followed.root, named.slice(link.path.length + 1)].filter(Boolean).join('/');
  };
  /* The state as it is now, of a repository git can be asked of. What is another since it was read last is something
     git did in a terminal, and is told: a watcher that says so a moment later finds nothing new to tell. */
  const now = async (opened: Opened): Promise<RootRead> => {
    const state = await opened.git.refresh();
    if (state.unavailable) throw new Refused('unavailable', state.unavailable);
    return state;
  };
  /* the changes a page names, each as it is now: one that is no longer a change is refused */
  const named = (disk: DiskProject, state: RootRead, files: readonly FileRef[]): Changed[] => {
    const changed = new Map(state.changed.map(change => [change.path, change]));
    const found = new Map<string, Changed>();
    for (const file of files) {
      const path = pathOf(disk, file);
      const change = changed.get(path);
      if (!change) throw new Refused('gone', `${path} is not changed any more.`);
      found.set(path, change);
    }
    return [...found.values()];
  };
  /* git's own words, where it is git that refused */
  const byGit = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof GitRefused) throw new Refused(error.missing ? 'unavailable' : BY_GIT, error.words);
      throw error;
    }
  };
  /* the path from the project's root folder a page names: an item by its file, or by its folder where it is one */
  const namedBy = (disk: DiskProject, file: FileRef | undefined): string =>
    file?.itemId ? pathOf(disk, file).replace(/\/$/, '') : (file?.path ?? '');
  /* the file of a linked repository a page names, which is one: by its path from the repository's folder */
  const fileOfLinked = (opened: Opened, linked: LinkedRoot, file: FileRef | undefined): string => {
    const named = namedBy(opened.disk, file);
    if (!named || named === linked.link.path) throw new Refused('invalid', 'No file was named.');
    return inLinked(linked, named);
  };
  const tracked = (state: RootRead): string[] =>
    state.changed.filter(change => change.state !== ChangeState.UNVERSIONED).map(change => change.path);

  /* What is read is asked of git at that moment, which is what "Refresh" asks for: a change no watcher told of shows,
     and every window that has the project open is told of it. */
  server.on(
    Git.method.read,
    async (request, call) => {
      const opened = await project(request, call);
      await opened.git.refresh();
      return snapshot(opened, accountOf(workspace, call));
    },
    true,
  );
  /* A part of the log of every root in one list (FR-041; contracts/git-concepts.md, "Several repositories"): the
     project's own repository first among the roots, then each linked one in the order the roots are told in, and the
     commits the newest first whichever root they are of. A file the log is kept to is of one repository: under a link
     of the one the link reads, and otherwise of the project's own. A folder has the linked repositories in it with
     it, and a link is both: a folder of the project, and what its repository has. A root git cannot be asked of has
     no commit. The next part is asked with the roots this one was read of before
     where it goes on: once a link is new, gone or in another place, it is not the next part of this log any more. */
  const logOfEvery = async (
    opened: Opened,
    request: MessageShape<typeof LogRequestSchema>,
  ): Promise<MessageInitShape<typeof LogPartSchema>> => {
    const { disk, git } = opened;
    await disk.levelsRead();
    const state = await git.state();
    const linked = disk.linkedRoots();
    const of = linked.map(one => one.link.id).join('.') + '/';
    if (request.after && !request.after.startsWith(of))
      throw new Refused('invalid', 'That is not where a part of this log ends.');
    const file = namedBy(disk, request.file);
    const under = linked.find(one => file.startsWith(one.link.path + '/'));
    const part = await byGit(() =>
      logOfRoots(
        [
          state.unavailable || !state.head || under
            ? null
            : {
                repository: git.repository,
                from: request.branch.trim(),
                within: [git.root, file].filter(Boolean).join('/'),
              },
          ...linked.map(one =>
            (under ? one === under : !file || one.link.path === file || one.link.path.startsWith(file + '/'))
              ? { repository: one.followed.tree, from: 'HEAD', within: inLinked(one, under ? file : '') }
              : null,
          ),
        ],
        {
          author: request.author,
          text: request.text,
          since: request.since,
          after: request.after.slice(of.length),
          limit: request.limit,
        },
      ),
    );
    if (!part) throw new Refused('invalid', 'That is not where a part of this log ends.');
    return {
      commits: part.commits.map(commit => ({
        ...commitOf(commit),
        root: commit.root ? linked[commit.root - 1].link.id : '',
        lane: commit.lane,
        parentLanes: commit.parentLanes,
      })),
      next: part.next && of + part.next,
    };
  };
  /* A part of the log, the newest first: of every branch and tag, or of the one that is named, and kept to the
     commits of a file or an item's folder, of an author, with a text, or since a moment. A repository git cannot be
     asked of, or with no commit yet, has none. */
  server.on(
    Git.method.log,
    async (request, call) => {
      const opened = await project(request, call);
      const { disk, git } = opened;
      if (request.everyRoot) return logOfEvery(opened, request);
      const linked = await linkedBy(opened, request.root);
      if (!linked) {
        const state = await git.state();
        if (state.unavailable || !state.head) return {};
        await disk.levelsRead();
      }
      /* an item is its file, or its folder where it is one */
      const file = namedBy(disk, request.file);
      /* the log of a linked repository is that of the project the link leads to, as the branch or the tag it follows
         has it: what the work tree the program keeps of it is at */
      const part = await byGit(() =>
        logPart(linked ? linked.followed.tree : git.repository, {
          from: linked ? 'HEAD' : request.branch.trim(),
          within: linked ? inLinked(linked, file) : [git.root, file].filter(Boolean).join('/'),
          author: request.author,
          text: request.text,
          since: request.since,
          after: request.after,
          limit: request.limit,
        }),
      );
      if (!part) throw new Refused('invalid', 'That is not where a part of this log ends.');
      return {
        commits: part.commits.map(commit => ({
          ...commitOf(commit),
          root: request.root,
          lane: commit.lane,
          parentLanes: commit.parentLanes,
        })),
        next: part.next,
      };
    },
    true,
  );
  /* a commit with its whole message, the files of the project it changed and the branches that have it */
  const commitAt = async (
    opened: Opened,
    hash: string,
  ): Promise<NonNullable<Awaited<ReturnType<typeof readCommit>>>> => {
    const found = await byGit(() => readCommit(opened.git.repository, hash.trim(), opened.git.root));
    if (!found) throw new Refused('unknown', `There is no commit ${hash} here.`);
    return found;
  };
  server.on(
    Git.method.readCommit,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      if (linked) {
        const { link, followed } = linked;
        const found = await byGit(() => readCommit(followed.tree, request.hash.trim(), followed.root));
        if (!found) throw new Refused('unknown', `There is no commit ${request.hash} here.`);
        return {
          commit: commitOf(found.commit),
          fullMessage: found.commit.message,
          files: found.files.map(file => fileUnder(opened.disk, link, file)),
          /* the clone has the branches of where it was cloned from as those of its remote */
          branches: found.branches.flatMap(name =>
            name.startsWith(CLONED_FROM) ? [name.slice(CLONED_FROM.length)] : [],
          ),
        };
      }
      await now(opened);
      const found = await commitAt(opened, request.hash);
      await opened.disk.levelsRead();
      return {
        commit: commitOf(found.commit),
        fullMessage: found.commit.message,
        files: found.files.map(file => fileOf(opened.disk, file)),
        branches: found.branches,
      };
    },
    true,
  );

  /* ---- a file: its difference, its history and who changed each line ---- */

  /* The file a page names, by its path from the repository's folder: an item that is a file, a file in an item that
     is a folder, or a path from the project's root folder with no item, as for a file whose item is gone. */
  const fileIn = async (opened: Opened, file: FileRef | undefined): Promise<string> => {
    if (file?.itemId) await opened.disk.levelsRead();
    const inRoot = file?.itemId ? pathOf(opened.disk, file).replace(/\/$/, '') : (file?.path ?? '');
    if (!inRoot) throw new Refused('invalid', 'No file was named.');
    return [opened.git.root, inRoot].filter(Boolean).join('/');
  };
  server.on(
    Git.method.diff,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      const { git } = opened;
      const sides = async (): Promise<DiffRead> => {
        if (linked) {
          /* what is on disk there is the work tree the program keeps, which is at the commit of the link */
          const { tree, commit } = linked.followed;
          const file = fileOfLinked(opened, linked, request.file);
          const previous = request.previousPath ? inLinked(linked, request.previousPath) : '';
          return byGit(() =>
            diffOf(tree, file, request.from.trim(), request.to.trim(), previous, commit, linked.followed.root),
          );
        }
        const state = await now(opened);
        const file = await fileIn(opened, request.file);
        const previous = request.previousPath ? [git.root, request.previousPath].filter(Boolean).join('/') : '';
        return byGit(() =>
          diffOf(git.repository, file, request.from.trim(), request.to.trim(), previous, state.head, git.root),
        );
      };
      const { before, after } = await sides();
      /* where one side is not shown as text, neither is */
      const notText = before.notText || after.notText;
      return {
        before: notText ? '' : before.text,
        after: notText ? '' : after.text,
        beforeMissing: before.missing,
        afterMissing: after.missing,
        notText,
      };
    },
    true,
  );
  server.on(
    Git.method.fileHistory,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      const state = linked ? undefined : await now(opened);
      const file = linked ? fileOfLinked(opened, linked, request.file) : await fileIn(opened, request.file);
      if (state && !state.head) return {};
      const part = await byGit(() =>
        historyOf(linked ? linked.followed.tree : opened.git.repository, file, request.after, request.limit),
      );
      if (!part) throw new Refused('invalid', 'That is not where a part of this history ends.');
      return {
        commits: part.commits.map(commit => ({
          ...commitOf(commit),
          lane: commit.lane,
          parentLanes: commit.parentLanes,
        })),
        next: part.next,
      };
    },
    true,
  );
  server.on(
    Git.method.annotate,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      if (!linked) await now(opened);
      const file = linked ? fileOfLinked(opened, linked, request.file) : await fileIn(opened, request.file);
      const lines = await byGit(() => annotate(linked ? linked.followed.tree : opened.git.repository, file));
      return { lines: lines.map(line => ({ ...line, hash: line.hash.slice(0, SHORT) })) };
    },
    true,
  );

  /* ---- changelists: a person's own, so only what that person is told changes ---- */
  const changeLists = async <T>(
    request: { projectId: string },
    call: Call,
    change: (kept: Parameters<typeof prune>[0], state: RootRead, disk: DiskProject) => T,
  ): Promise<T> => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const state = await opened.git.state();
    const done = await listsOf(opened.disk.id).change(account.id, kept => change(kept, state, opened.disk));
    await tell(opened, call);
    return done;
  };
  server.on(Git.method.addChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => add(kept, request.name, request.active, tracked(state)));
    return {};
  });
  server.on(Git.method.renameChangelist, async (request, call) => {
    await changeLists(request, call, kept => rename(kept, request.id, request.name));
    return {};
  });
  server.on(Git.method.removeChangelist, async (request, call) => {
    await changeLists(request, call, kept => remove(kept, request.id));
    return {};
  });
  server.on(Git.method.setActiveChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => setActive(kept, request.id, tracked(state)));
    return {};
  });
  server.on(Git.method.moveToChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state, disk) =>
      move(
        kept,
        named(disk, state, request.files)
          .filter(change => change.state !== ChangeState.UNVERSIONED)
          .map(change => change.path),
        request.changelist,
      ),
    );
    return {};
  });

  /* ---- commit and rollback ---- */
  server.on(Git.method.commit, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const message = request.message.trim();
    if (!message) throw new Refused('invalid', 'Write a commit message first.');
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (request.amend && !state.head) throw new Refused('invalid', 'There is no commit to amend yet.');
      if (!files.length && !request.amend) throw new Refused('invalid', 'Select at least one file to commit.');
      await byGit(() =>
        commit(
          git.repository,
          git.root,
          files,
          message,
          request.amend,
          join(workspace.folders.data, 'scratch'),
          workspace.commitsAs?.(account),
        ),
      );
      await listsOf(disk.id).change(account.id, kept => committedWith(kept, message));
      await git.refresh(false);
      await tell(opened, call);
      const where = state.branch ? ` ${request.amend ? 'on' : 'to'} ${state.branch}` : '';
      const committed = request.amend
        ? `Amended the last commit${where}`
        : `Committed ${plural(files.length, 'file')}${where}`;
      if (!request.push) return { message: committed };
      /* "Commit and Push": the commit is made whatever the remote says, and the words say both */
      try {
        return { message: `${committed} and pushed to ${(await send(opened, call, false)).tracking}` };
      } catch (error) {
        if (error instanceof Refused)
          throw new Refused(error.code, `${committed}. ${error.message}`, error.actionLabel, error.actionMethod);
        throw error;
      }
    });
  });
  /* "Add to VCS": files git does not track are added to it. What is a change already is not named here. */
  server.on(Git.method.add, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const files = named(disk, await now(opened), request.files);
      const known = files.find(file => file.state !== ChangeState.UNVERSIONED);
      if (known) throw new Refused('invalid', `${known.path} is tracked by git already.`);
      if (!files.length) throw new Refused('invalid', 'Select at least one file that git does not track.');
      await byGit(() => addToGit(git.repository, git.root, files));
      await git.refresh(false);
      await tell(opened, call);
      return { message: `Added ${plural(files.length, 'file')} to git` };
    });
  });
  server.on(Git.method.rollback, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (!files.length) throw new Refused('invalid', 'Select at least one file to roll back.');
      const untracked = files.find(file => file.state === ChangeState.UNVERSIONED);
      if (untracked)
        throw new Refused('invalid', `${untracked.path} is not tracked by git: there is nothing to roll back.`);
      const owners = new Set(files.map(file => ownerOf(disk, file.path)));
      await byGit(() => rollback(git.repository, git.root, files, request.deleteAdded));
      /* the files are as the last commit has them: every window is told what that changed in the project */
      await workspace.opened.changed(
        disk.id,
        files.flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])]),
        call,
      );
      await git.refresh(false);
      await tell(opened, call);
      const [only] = owners;
      return {
        message:
          owners.size === 1
            ? `Rolled back local changes in ${only.found.name}`
            : `Rolled back local changes in ${plural(files.length, 'file')}`,
      };
    });
  });

  /* ---- the shelf: a person's own, as the changelists are ---- */
  /* Sets changes aside under a name: null where there was nothing in them. Whoever calls it tells what that changed
     in the project. */
  const setAside = async (
    opened: Opened,
    account: Account,
    files: readonly Changed[],
    name: string,
  ): Promise<Shelved | null> => {
    const { disk, git } = opened;
    const kept = shelfOf(disk.id);
    const id = newShortGuid();
    const shelved = await byGit(() => shelve(git.repository, git.root, files, kept.patches(account.id, id)));
    if (!shelved.length) return null;
    const one: Shelved = { id, name, at: new Date().toISOString(), deleted: false, files: shelved };
    await kept.change(account.id, shelf => {
      shelf.shelved.unshift(one);
    });
    return one;
  };
  /* Brings files of a shelved change back, all of them where none is named, into a changelist where one is named.
     With `off`, what came back is taken off the shelf: a shelved change that came back whole is listed as deleted,
     with its files, so that it can be restored. Whoever calls it tells what that changed in the project. */
  const bringBack = async (
    opened: Opened,
    account: Account,
    id: string,
    paths: readonly string[],
    changelist: string,
    off: boolean,
  ): Promise<Unshelved> => {
    const { disk, git } = opened;
    const kept = shelfOf(disk.id);
    const one = shelvedOf(await kept.of(account.id), id);
    const asked = paths.length ? one.files.filter(file => paths.includes(file.path)) : one.files;
    if (!asked.length) throw new Refused('invalid', 'Select at least one file to unshelve.');
    const lists = await listsOf(disk.id).of(account.id);
    if (changelist && !lists.changelists.some(list => list.id === changelist))
      throw new Refused('unknown', 'That changelist is not there any more.');
    const done = await byGit(() => unshelve(git.repository, kept.patches(account.id, one.id), asked));
    if (!done.applied.length) return done;
    if (changelist)
      await listsOf(disk.id).change(account.id, mine =>
        move(
          mine,
          done.applied.map(file => file.path),
          changelist,
        ),
      );
    if (off) {
      const left = one.files.filter(file => !done.applied.includes(file));
      await kept.change(account.id, shelf => {
        const now = shelvedOf(shelf, one.id);
        if (left.length) now.files = left;
        else now.deleted = true;
      });
      if (left.length)
        await kept.forget(
          account.id,
          one.id,
          done.applied.map(file => file.patch),
        );
    }
    return done;
  };
  /* what bringing files back came to, in words: the conflicts, and what stays on the shelf with git's words for it */
  const cameBack = (done: Unshelved): string => {
    const conflicts = done.conflicts.length
      ? `, with conflicts in ${done.conflicts.map(file => file.path).join(', ')}`
      : '';
    const failed = done.failed.length
      ? `. ${plural(done.failed.length, 'file')} could not be brought back and ${done.failed.length === 1 ? 'stays' : 'stay'} on the shelf: ${done.failed[0].words}`
      : '';
    return conflicts + failed;
  };
  server.on(
    Git.method.readShelf,
    async (request, call) => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      const shelf = await shelfOf(opened.disk.id).of(account.id);
      return {
        shelved: shelf.shelved.map(one => ({
          id: one.id,
          name: one.name,
          at: one.at,
          deleted: one.deleted,
          files: one.files.map(file => ({ path: file.path, state: file.state })),
        })),
      };
    },
    true,
  );
  server.on(Git.method.shelve, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (!files.length) throw new Refused('invalid', 'Select at least one file to shelve.');
      const conflicted = files.find(file => file.state === ChangeState.CONFLICTED);
      if (conflicted)
        throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before it is shelved.`);
      const name = request.name.trim() || 'Changes';
      const shelved = await setAside(opened, account, files, name);
      if (!shelved) throw new Refused('invalid', 'There is nothing to shelve in these files.');
      await workspace.opened.changed(disk.id, shelved.files.flatMap(pathsOf), call);
      await git.refresh(false);
      await tell(opened, call);
      return { message: `Shelved ${plural(shelved.files.length, 'file')} as ${name}` };
    });
  });
  server.on(Git.method.unshelve, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      await now(opened);
      const done = await bringBack(opened, account, request.id, request.paths, request.changelist, request.remove);
      /* nothing came back: git's words of the first file say why */
      if (!done.applied.length) throw new Refused(BY_GIT, done.failed[0]?.words ?? 'Nothing was unshelved.');
      await workspace.opened.changed(disk.id, done.applied.flatMap(pathsOf), call);
      await git.refresh(false);
      await tell(opened, call);
      return { message: `Unshelved ${plural(done.applied.length, 'file')}${cameBack(done)}` };
    });
  });
  /* "Delete…": a shelved change is listed as deleted first, and deleted for good from there */
  server.on(Git.method.dropShelved, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const kept = shelfOf(opened.disk.id);
    const forGood = await kept.change(account.id, shelf => {
      const one = shelvedOf(shelf, request.id);
      if (!one.deleted) {
        one.deleted = true;
        return false;
      }
      shelf.shelved = shelf.shelved.filter(other => other !== one);
      return true;
    });
    if (forGood) await kept.forget(account.id, request.id);
    return {};
  });
  server.on(Git.method.restoreShelved, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await shelfOf(opened.disk.id).change(account.id, shelf => {
      shelvedOf(shelf, request.id).deleted = false;
    });
    return {};
  });

  /* ---- fetch and Update Project ---- */
  const hasRemote = (state: RootRead): boolean => state.refs.some(ref => ref.kind === RefKind.REMOTE);
  /* "Fetch": the remotes are asked, and nothing is taken in */
  server.on(Git.method.fetch, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    await now(opened);
    await byGit(() => fetch(opened.git.repository));
    const state = await opened.git.refresh(false);
    await tell(opened, call);
    if (!state.upstream && !hasRemote(state))
      throw new Refused(NO_REMOTE, 'This repository has no remote: there is nothing to fetch.');
    return {
      message:
        state.upstream && state.behind
          ? `Fetched. ${state.upstream} has ${plural(state.behind, 'commit')} to take in.`
          : 'Fetch successful',
    };
  });
  /* The changes of the project that are not committed, set aside on the shelf before something moves the files of the
     repository: a shelved change for each changelist they are in, under a name that says before what. What it
     answers puts them back into their changelists, and tells every window what is another now. */
  async function changesAside(
    opened: Opened,
    account: Account,
    call: Call,
    before: RootRead,
    what: string,
  ): Promise<{
    /* the names of the shelved changes */
    names: string[];
    /* the paths that are another by now; what the caller moves is added to them */
    touched: Set<string>;
    /* puts what was set aside back, and says in words what did not come back as it was */
    back: () => Promise<string>;
    /* tells every window what is another now: in the files, and in what git says */
    told: () => Promise<RootRead>;
  }> {
    const { disk, git } = opened;
    const lists = await listsOf(disk.id).of(account.id);
    const perList = new Map<string, Changed[]>();
    for (const change of before.changed)
      if (change.state !== ChangeState.UNVERSIONED) {
        const list = listOf(lists, change.path);
        perList.set(list, [...(perList.get(list) ?? []), change]);
      }
    const at = inFull(new Date(workspace.clock.now()));
    const aside: { shelved: Shelved; list: string }[] = [];
    const touched = new Set<string>();
    for (const [list, changes] of perList) {
      const name = lists.changelists.find(one => one.id === list)?.name ?? 'Changes';
      const shelved = await setAside(opened, account, changes, `Uncommitted changes before ${what} at ${at} [${name}]`);
      if (shelved) aside.push({ shelved, list });
      for (const path of shelved?.files.flatMap(pathsOf) ?? []) touched.add(path);
    }
    const back = async (): Promise<string> => {
      const words: string[] = [];
      for (const { shelved, list } of aside) {
        const stillThere = lists.changelists.some(one => one.id === list);
        const done = await bringBack(opened, account, shelved.id, [], stillThere ? list : '', true);
        const said = cameBack(done);
        if (said) words.push(`Your uncommitted changes came back${said}`);
      }
      return words.length ? '. ' + words.join('. ') : '';
    };
    const told = async (): Promise<RootRead> => {
      await workspace.opened.changed(disk.id, touched, call);
      const state = await git.refresh(false);
      await tell(opened, call);
      return state;
    };
    return { names: aside.map(one => one.shelved.name), touched, back, told };
  }

  const upToDate = ({ link, followed }: LinkedRoot): string => `${link.found.name} is up to date with ${followed.ref}`;
  /* Updates linked repositories: the remote of each is asked once, and the work tree of the branch its link follows
     is brought to where that branch stands now. Answers in words what is another, with the commits that came in and
     the files of each link they changed, and the refusals of those whose remote could not be asked. */
  async function updateLinked(
    opened: Opened,
    roots: readonly LinkedRoot[],
    call: Call,
  ): Promise<{ words: string[]; files: CommitFileInit[]; commits: CommitInit[]; refused: Refused[] }> {
    const { disk } = opened;
    const words: string[] = [];
    const files: CommitFileInit[] = [];
    const commits: CommitInit[] = [];
    const refused: Refused[] = [];
    const changed = new Set<string>();
    const moved: { tree: string; before: string; after: string; links: LinkedRoot[] }[] = [];
    /* links that follow the same branch of the same repository read one work tree, which is updated once */
    const trees = new Map<string, LinkedRoot[]>();
    for (const root of roots) trees.set(root.followed.tree, [...(trees.get(root.followed.tree) ?? []), root]);
    for (const [tree, links] of trees) {
      const names = listed(links.map(one => one.link.found.name));
      try {
        const { before, after, ref, paths } = await disk.update(links[0].link);
        for (const path of paths) changed.add(path);
        if (before === after) continue;
        words.push(`${names} ${links.length === 1 ? 'is' : 'are'} updated to ${after.slice(0, SHORT)} of ${ref}`);
        if (before) moved.push({ tree, before, after, links });
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        refused.push(new Refused(error.code, `${names} could not be updated: ${error.message}`));
      }
    }
    /* what git says of them is told with the links that are read anew; a file that came in is of the item it is of
       once they were */
    if (changed.size) await workspace.opened.changed(disk.id, changed, call);
    await disk.levelsRead();
    for (const { tree, before, after, links } of moved) {
      commits.push(...(await byGit(() => commitsOf(tree, before, after))).map(commit => commitOf(commit)));
      for (const { link, followed } of links)
        for (const file of await byGit(() => filesBetween(tree, before, after, followed.root)))
          files.push(fileUnder(disk, link, file));
    }
    return { words, files, commits, refused };
  }

  /* "Update Project": a fetch, and then what the branch that is followed has is taken in as asked. The changes of the
     project that are not committed are set aside on the shelf first, a shelved change for each changelist, and put
     back into their changelists afterwards; where the update stops at a conflict they stay on the shelf until it is
     concluded, and where git refuses the update everything is as it was. */
  server.on(Git.method.update, async (request, call): Promise<UpdateInfo> => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const linked = await linkedBy(opened, request.root);
    /* a linked repository is updated as its link is: the remote is asked, and what is read is where its branch
       stands now. Nothing is merged or rebased there, as nothing is committed there. */
    if (linked)
      return inTurn(opened, async () => {
        const brought = await updateLinked(opened, [linked], call);
        if (brought.refused.length) throw brought.refused[0];
        return {
          message: sentences(brought.words) || upToDate(linked),
          files: brought.files,
          commits: brought.commits,
        };
      });
    const how = TAKING[request.how];
    if (!how) throw new Refused('invalid', 'Choose whether to merge or to rebase.');
    return inTurn(opened, async () => {
      /* "Update Project" updates every repository of the project: the linked ones first, which nothing stops, and
         then its own. Where its own has nothing to update from, what the linked ones brought is the answer. */
      await opened.disk.levelsRead();
      const brought = await updateLinked(opened, opened.disk.linkedRoots(), call);
      const said = [...brought.words, ...brought.refused.map(refusal => refusal.message)];
      try {
        const done = await updateOwn(opened, account, how, call);
        return {
          message: sentences([done.message ?? '', ...said]),
          files: [...(done.files ?? []), ...brought.files],
          commits: [...(done.commits ?? []), ...brought.commits],
        };
      } catch (error) {
        const nothing = error instanceof Refused && (error.code === NO_REMOTE || error.code === NO_UPSTREAM);
        if (!nothing || !brought.words.length) throw error;
        return { message: sentences([...said, error.message]), files: brought.files, commits: brought.commits };
      }
    });
  });
  const updateOwn = async (opened: Opened, account: Account, how: Taking, call: Call): Promise<UpdateInfo> => {
    const { disk, git } = opened;
    const first = await now(opened);
    const middle = MIDDLE[first.operation];
    if (middle)
      throw new Refused(
        'invalid',
        `The repository is in the middle of ${middle}: conclude or abort it before the project is updated.`,
      );
    if (!first.branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to update.');
    await byGit(() => fetch(git.repository));
    const before = await now(opened);
    const { branch, upstream } = before;
    const theirs = before.refs.find(ref => ref.kind === RefKind.REMOTE && ref.name === upstream);
    if (!theirs) {
      await tell(opened, call);
      if (upstream)
        throw new Refused(NO_UPSTREAM, `${upstream}, which ${branch} follows, is not on the remote any more.`);
      if (!hasRemote(before))
        throw new Refused(NO_REMOTE, 'This repository has no remote: there is nothing to update from.');
      throw new Refused(
        NO_UPSTREAM,
        `${branch} follows no branch of a remote, so there is nothing to update it from. Push it, and it follows the branch the push makes.`,
        'Push…',
        methodName(Git.method.push),
      );
    }
    const gone = how === 'reset' ? before.ahead : 0;
    if (!before.behind && !gone) {
      await tell(opened, call);
      return { message: 'All files are up to date' };
    }
    const conflicted = before.changed.find(change => change.state === ChangeState.CONFLICTED);
    if (conflicted)
      throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before the project is updated.`);
    const commits = await byGit(() => commitsOf(git.repository, branch, upstream));

    const { names, touched, back, told } = await changesAside(opened, account, call, before, 'Update');

    try {
      if (how === 'reset') {
        const lost = await byGit(() => lostByReset(git.repository, before.head, theirs.full));
        if (lost.length)
          throw new Refused(
            'invalid',
            `A reset would lose ${lost.length === 1 ? 'a file' : 'files'} of the repository that ${lost.length === 1 ? 'is' : 'are'} changed and not committed: ${lost.join(', ')}. Commit or remove ${lost.length === 1 ? 'it' : 'them'} first.`,
          );
      }
      await byGit(() => take(git.repository, how, upstream, theirs.full));
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      /* what may be another in the files by now is everything between the two branches */
      for (const file of await filesBetween(git.repository, before.head, theirs.full, git.root).catch(() => []))
        for (const path of pathsOf(file)) touched.add(path);
      const state = await git.refresh(false);
      if (!MIDDLE[state.operation]) {
        /* git refused: everything is as it was, and its own words say why */
        await back();
        await told();
        throw error;
      }
      await told();
      return {
        message: stoppedAt(how === 'merge' ? 'merge' : 'rebase', branch, upstream, state, names),
        commits: commits.map(commit => commitOf(commit)),
      };
    }

    const after = await git.refresh(false);
    const files = await byGit(() => filesBetween(git.repository, before.head, after.head, git.root));
    for (const file of files) for (const path of pathsOf(file)) touched.add(path);
    const cameBackAs = await back();
    await told();
    await disk.levelsRead();
    return {
      message:
        (gone
          ? `${branch} is as ${upstream} has it: ${plural(gone, 'commit')} that ${gone === 1 ? 'was' : 'were'} not pushed ${gone === 1 ? 'is' : 'are'} gone`
          : files.length
            ? `${plural(files.length, 'file')} updated in ${plural(commits.length, 'commit')}`
            : `No file of this project is another in ${plural(commits.length, 'commit')}`) + cameBackAs,
      files: files.map(file => fileOf(disk, file)),
      commits: commits.map(commit => commitOf(commit)),
    };
  };

  /* ---- push ---- */
  /* where a push of the branch that is checked out goes */
  const pushing = (state: RootRead): Target => {
    if (!state.branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to push.');
    return targetOf(state);
  };
  /* "Push Commits": what a push would send, commit by commit with the files of the project each changed */
  server.on(Git.method.outgoing, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const { disk, git } = opened;
    const state = await now(opened);
    const target = pushing(state);
    const going = await byGit(() => outgoing(git.repository, state, target, git.root));
    await disk.levelsRead();
    return {
      branch: state.branch,
      remote: target.remote,
      remoteBranch: target.branch,
      newBranch: !target.exists,
      protectedBranch: isProtected(target.branch),
      commits: going.map(({ commit, files }) =>
        commitOf(
          commit,
          files.map(file => fileOf(disk, file)),
        ),
      ),
    };
  });
  /* Sends the branch that is checked out, and says in words what went. A push the remote took none of because it has
     commits that are not here is told apart from any other refusal, for which the remote's own words are the answer:
     the remote is asked what it has, as a fetch does, and where that is more than is here the push is "rejected". A
     push that writes over is not asked again that way: a fetch would make its lease good. */
  async function send(opened: Opened, call: Call, force: boolean): Promise<{ message: string; tracking: string }> {
    const { git } = opened;
    const state = await now(opened);
    const target = pushing(state);
    const { tracking } = target;
    if (force && isProtected(target.branch))
      throw new Refused('invalid', `${target.branch} is a protected branch: it is not force pushed.`);
    const ahead = target.exists ? (await byGit(() => commitsOf(git.repository, tracking, state.branch))).length : 0;
    const over = force && target.exists ? await byGit(() => missing(git.repository, state, target)) : 0;
    if (target.exists && !ahead && !over) return { message: 'Everything is up to date', tracking };
    try {
      await byGit(() => push(git.repository, state, target, force));
    } catch (error) {
      if (!(error instanceof Refused) || error.code !== BY_GIT || force) {
        await git.refresh(false);
        await tell(opened, call);
        throw error;
      }
      const fetched = await fetch(git.repository).then(
        () => true,
        () => false,
      );
      const after = await git.refresh(false);
      await tell(opened, call);
      const there = fetched && after.refs.some(ref => ref.kind === RefKind.REMOTE && ref.name === tracking);
      const behind = there ? await missing(git.repository, after, target).catch(() => 0) : 0;
      if (!behind) throw error;
      throw new Refused(
        REJECTED,
        `Push of ${state.branch} was rejected: ${tracking} has ${plural(behind, 'commit')} that ${behind === 1 ? 'is' : 'are'} not here. Remote changes need to be merged before pushing.`,
        'Update Project…',
        methodName(Git.method.update),
      );
    }
    await git.refresh(false);
    await tell(opened, call);
    return {
      message: force
        ? `Force pushed ${state.branch} to ${tracking}`
        : target.exists
          ? `Pushed ${plural(ahead, 'commit')} to ${tracking}`
          : `Pushed ${state.branch} to new branch ${tracking}`,
      tracking,
    };
  }
  server.on(Git.method.push, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => ({ message: (await send(opened, call, request.forceWithLease)).message }));
  });

  /* ---- branches ---- */
  /* nothing moves the branch while the repository is in the middle of something */
  const notInTheMiddle = (state: RootRead, before: string): void => {
    const middle = MIDDLE[state.operation];
    if (middle)
      throw new Refused(
        'invalid',
        `The repository is in the middle of ${middle}: conclude or abort it before ${before}.`,
      );
  };
  /* a branch that was checked out is among the person's recent ones */
  const recent = (opened: Opened, account: Account, ...branches: string[]): Promise<void> =>
    listsOf(opened.disk.id).change(account.id, kept => {
      for (const branch of branches) if (branch) checkedOut(kept, branch);
    });
  /* Tells every window what is another after the commit that is checked out became another: the files between the
     two commits, with those somebody names beside them, and what git says now. */
  const movedFrom = async (
    opened: Opened,
    call: Call,
    from: string,
    beside: Iterable<string> = [],
  ): Promise<RootRead> => {
    const { disk, git } = opened;
    const state = await git.refresh(false);
    const touched = new Set(beside);
    if (from && state.head && from !== state.head)
      for (const file of await filesBetween(git.repository, from, state.head, git.root).catch(() => []))
        for (const path of pathsOf(file)) touched.add(path);
    if (touched.size) await workspace.opened.changed(disk.id, touched, call);
    await tell(opened, call);
    return state;
  };
  server.on(Git.method.createBranch, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const name = request.name.trim();
    if (!name) throw new Refused('invalid', 'A branch needs a name.');
    return inTurn(opened, async () => {
      const { git } = opened;
      const before = await now(opened);
      if (request.checkout) notInTheMiddle(before, 'another branch is checked out');
      const refusal = await byGit(() => createBranch(git.repository, name, request.at.trim(), request.checkout)).then(
        () => null,
        (error: unknown) => error,
      );
      /* a branch that was made and could not be checked out is there all the same */
      const after = await git.refresh(false);
      if (request.checkout && after.branch === name) await recent(opened, account, before.branch, name);
      await movedFrom(opened, call, before.head);
      if (refusal) throw refusal;
      return { message: `Branch ${name} was created` };
    });
  });
  /* Checks out a branch, or a tag or a commit with no branch. Changes that are not committed stay where the checkout
     writes over none of them. Where it would, it is refused with their names, until it is asked for as "Smart
     Checkout", which sets the changes of the project aside on the shelf and puts them back, or as "Force Checkout",
     which gives the changes up as git's forced checkout does. */
  server.on(Git.method.checkout, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const asked = request.ref.trim();
    if (!asked) throw new Refused('invalid', 'Say which branch, tag or commit to check out.');
    return inTurn(opened, async () => {
      const { git } = opened;
      const before = await now(opened);
      notInTheMiddle(before, 'another branch is checked out');
      const to = destinationOf(before, asked);
      if (to.branch && to.branch === before.branch) return { message: `${to.label} is checked out already` };
      const way = await byGit(() => inTheWay(git.repository, before, to.at, git.root));
      if (way.length && !request.smart && !request.force)
        throw new Refused(
          IN_THE_WAY,
          `Your local changes to the following ${way.length === 1 ? 'file' : 'files'} would be overwritten by checkout:\n${way
            .map(change => change.path)
            .sort()
            .join('\n')}`,
        );
      let back = (): Promise<string> => Promise.resolve('');
      let touched = new Set<string>();
      if (way.length && request.smart)
        ({ back, touched } = await changesAside(opened, account, call, before, 'Checkout'));
      else if (way.length) {
        /* as a forced checkout of git: every change to a file git tracks, and the files it does not track that are in
           the way */
        const given = [
          ...before.changed.filter(change => change.state !== ChangeState.UNVERSIONED),
          ...way.filter(change => change.state === ChangeState.UNVERSIONED),
        ];
        await byGit(() => giveUp(git.repository, git.root, given));
        for (const change of given) for (const path of pathsOf(change)) touched.add(path);
      }
      try {
        await byGit(() => checkout(git.repository, to));
      } catch (error) {
        /* git refused: the changes that were set aside are back, and its own words say why */
        await back();
        await movedFrom(opened, call, before.head, touched);
        throw error;
      }
      const cameBackAs = await back();
      const after = await git.refresh(false);
      await recent(opened, account, before.branch, after.branch);
      await movedFrom(opened, call, before.head, touched);
      return { message: `Checked out ${to.label}${cameBackAs}` };
    });
  });
  server.on(Git.method.renameBranch, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const [name, to] = [request.name.trim(), request.to.trim()];
    if (!to) throw new Refused('invalid', 'A branch needs a name.');
    return inTurn(opened, async () => {
      await now(opened);
      await byGit(() => renameBranch(opened.git.repository, name, to));
      await listsOf(opened.disk.id).change(account.id, kept => {
        kept.branches = kept.branches.map(branch => (branch === name ? to : branch));
      });
      await opened.git.refresh(false);
      await tell(opened, call);
      return { message: `Renamed ${name} to ${to}` };
    });
  });
  /* Deletes a branch, and says how many of its commits were not merged and the commit it was at: the page offers to
     restore it there, as a JetBrains IDE does. The branch that is checked out is not deleted. */
  server.on(Git.method.deleteBranch, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const name = request.name.trim();
    return inTurn(opened, async () => {
      const { git } = opened;
      const before = await now(opened);
      if (name === before.branch)
        throw new Refused('invalid', `${name} is checked out: check out another branch before it is deleted.`);
      const branch = before.refs.find(ref => ref.kind === RefKind.LOCAL && ref.name === name);
      if (!branch) throw new Refused('unknown', `There is no branch ${name} here.`);
      const lost = await byGit(() => notMerged(git.repository, before, name));
      await byGit(() => deleteBranch(git.repository, name, request.unmerged));
      await git.refresh(false);
      await tell(opened, call);
      return {
        message:
          `Deleted branch ${name}` +
          (lost ? `, with ${plural(lost, 'commit')} that ${lost === 1 ? 'was' : 'were'} not merged` : ''),
        hash: branch.full,
      };
    });
  });
  /* Merges a branch into the one that is checked out, or rebases that one on it, with the changes of the project that
     are not committed set aside and put back as an update does. */
  const integrate =
    (how: 'merge' | 'rebase') =>
    async (request: { projectId: string; root: string; ref: string }, call: Call): Promise<{ message: string }> => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      await own(opened, request.root);
      const other = request.ref.trim();
      return inTurn(opened, async () => {
        const { git } = opened;
        const before = await now(opened);
        notInTheMiddle(before, how === 'merge' ? 'a branch is merged' : 'the branch is rebased');
        const { branch } = before;
        if (!branch)
          throw new Refused(
            'invalid',
            `No branch is checked out: there is nothing to ${how === 'merge' ? 'merge into' : 'rebase'}.`,
          );
        const theirs = before.refs.find(ref => ref.name === other);
        if (!theirs) throw new Refused('unknown', `There is no branch or tag ${other} here.`);
        if (other === branch) throw new Refused('invalid', `${branch} is the branch that is checked out.`);
        const coming = await byGit(() => commitsOf(git.repository, branch, other));
        if (!coming.length)
          return { message: how === 'merge' ? 'Already up to date' : `${branch} is up to date with ${other}` };
        const conflicted = before.changed.find(change => change.state === ChangeState.CONFLICTED);
        if (conflicted) throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it first.`);
        const { names, touched, back, told } = await changesAside(
          opened,
          account,
          call,
          before,
          how === 'merge' ? 'Merge' : 'Rebase',
        );
        try {
          await byGit(() => take(git.repository, how, other, theirs.full));
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          for (const file of await filesBetween(git.repository, before.head, theirs.full, git.root).catch(() => []))
            for (const path of pathsOf(file)) touched.add(path);
          const state = await git.refresh(false);
          if (!MIDDLE[state.operation]) {
            /* git refused: everything is as it was, and its own words say why */
            await back();
            await told();
            throw error;
          }
          await told();
          return { message: stoppedAt(how, branch, other, state, names) };
        }
        const after = await git.refresh(false);
        for (const file of await filesBetween(git.repository, before.head, after.head, git.root).catch(() => []))
          for (const path of pathsOf(file)) touched.add(path);
        const cameBackAs = await back();
        await told();
        return {
          message: (how === 'merge' ? `Merged ${other} into ${branch}` : `Rebased ${branch} on ${other}`) + cameBackAs,
        };
      });
    };
  server.on(Git.method.merge, integrate('merge'));
  server.on(Git.method.rebase, integrate('rebase'));
  /* a branch, a tag or a commit beside what is checked out: the commits each has that the other has not, and the
     files of the project that are another there */
  server.on(Git.method.compare, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const { disk, git } = opened;
    const state = await now(opened);
    const found = await byGit(() => compare(git.repository, state, request.ref.trim(), git.root));
    await disk.levelsRead();
    return {
      theirs: found.theirs.map(commit => commitOf(commit)),
      ours: found.ours.map(commit => commitOf(commit)),
      files: found.files.map(file => fileOf(disk, file)),
    };
  });

  /* ---- from a commit ---- */
  /* Applies the change of a commit on top of what is checked out, or takes it back, as a commit of its own. The
     changes of the project that are not committed are set aside and put back as an update does; where it stops at a
     conflict they stay on the shelf until it is concluded, and where git refuses everything is as it was. */
  const applying =
    (how: 'cherry-pick' | 'revert') =>
    async (request: { projectId: string; root: string; hash: string }, call: Call): Promise<{ message: string }> => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      await own(opened, request.root);
      return inTurn(opened, async () => {
        const { git } = opened;
        const before = await now(opened);
        notInTheMiddle(before, how === 'cherry-pick' ? 'a commit is cherry-picked' : 'a commit is reverted');
        const conflicted = before.changed.find(change => change.state === ChangeState.CONFLICTED);
        if (conflicted) throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it first.`);
        const { commit, files } = await commitAt(opened, request.hash);
        const subject = commit.message.split('\n', 1)[0];
        const { names, touched, back, told } = await changesAside(
          opened,
          account,
          call,
          before,
          how === 'cherry-pick' ? 'Cherry-Pick' : 'Revert',
        );
        for (const file of files) for (const path of pathsOf(file)) touched.add(path);
        try {
          await byGit(() => (how === 'cherry-pick' ? cherryPick : revert)(git.repository, commit.hash));
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          const state = await git.refresh(false);
          if (!MIDDLE[state.operation]) {
            /* git refused: everything is as it was, and its own words say why */
            await back();
            await told();
            throw error;
          }
          await told();
          return { message: stoppedIn(how, commit.short, state, names, error.message) };
        }
        const cameBackAs = await back();
        await told();
        return {
          message:
            `${how === 'cherry-pick' ? 'Cherry-pick' : 'Revert'} successful: ${commit.short} ${subject}` + cameBackAs,
        };
      });
    };
  server.on(Git.method.cherryPick, applying('cherry-pick'));
  server.on(Git.method.revert, applying('revert'));
  /* "Reset Current Branch to Here…": soft leaves the files and what is to be committed, mixed leaves the files, and
     hard leaves neither, which the page says before it asks for it. A hard reset gives up the changes of the project,
     and is refused where it would lose a change of the repository outside the project's root folder. */
  server.on(Git.method.reset, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const mode = modeOf(request.mode);
    if (!mode) throw new Refused('invalid', 'Choose how the branch is reset: soft, mixed or hard.');
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const before = await now(opened);
      notInTheMiddle(before, 'the branch is reset');
      const { branch } = before;
      if (!branch) throw new Refused('invalid', 'No branch is checked out: there is nothing to reset.');
      const { commit } = await commitAt(opened, request.hash);
      const touched = new Set<string>();
      if (mode === 'hard') {
        const inside = git.root ? git.root + '/' : '';
        const lost = (await byGit(() => lostByReset(git.repository, before.head, commit.hash))).filter(
          path => !path.startsWith(inside),
        );
        if (lost.length)
          throw new Refused(
            'invalid',
            `A hard reset would lose ${lost.length === 1 ? 'a file' : 'files'} outside this project that ${lost.length === 1 ? 'is' : 'are'} changed and not committed: ${lost.join(', ')}. Commit or remove ${lost.length === 1 ? 'it' : 'them'} first.`,
          );
        for (const change of before.changed) for (const path of pathsOf(change)) touched.add(path);
        for (const file of await byGit(() => filesBetween(git.repository, before.head, commit.hash, git.root)))
          for (const path of pathsOf(file)) touched.add(path);
      }
      await byGit(() => reset(git.repository, commit.hash, mode));
      await workspace.opened.changed(disk.id, touched, call);
      await git.refresh(false);
      await tell(opened, call);
      return { message: `Reset ${branch} to ${commit.short}` };
    });
  });

  /* ---- conflicts ---- */
  /* The files a page names that git says are in conflict at this moment, each by its path from the project's root
     folder. A file that is in no conflict, or no longer, is refused: nothing else is read or written here. */
  const inConflict = async (
    opened: Opened,
    state: RootRead,
    files: readonly (FileRef | undefined)[],
  ): Promise<string[]> => {
    const { disk } = opened;
    await disk.levelsRead();
    const conflicted = new Set(conflictedIn(state));
    const paths = files.map(file => {
      const path = file?.itemId ? pathOf(disk, file).replace(/\/$/, '') : (file?.path ?? '');
      if (!path) throw new Refused('invalid', 'No file was named.');
      if (!conflicted.has(path)) throw new Refused('gone', `${path} is not in conflict.`);
      return path;
    });
    return [...new Set(paths)];
  };
  const inRepository = (opened: Opened, path: string): string => [opened.git.root, path].filter(Boolean).join('/');
  /* the sides of a file in conflict, and the file as it is on disk */
  server.on(
    Git.method.conflict,
    async (request, call) => {
      const opened = await project(request, call);
      await own(opened, request.root);
      const state = await now(opened);
      const [path] = await inConflict(opened, state, [request.file]);
      const read = await byGit(() => conflictOf(opened.git.repository, inRepository(opened, path), state.operation));
      /* where one of them is not shown as text, none is */
      const notText = read.yours.notText || read.base.notText || read.theirs.notText || read.result.notText;
      const text = (side: Side): string => (notText ? '' : side.text);
      return {
        yours: text(read.yours),
        base: text(read.base),
        theirs: text(read.theirs),
        result: text(read.result),
        yoursMissing: read.yours.missing,
        baseMissing: read.base.missing,
        theirsMissing: read.theirs.missing,
        notText,
      };
    },
    true,
  );
  /* what was resolved is told: the file to every window, and what git and the error panel say of it */
  const resolved = async (opened: Opened, paths: readonly string[], call: Call): Promise<void> => {
    await workspace.opened.changed(opened.disk.id, paths, call);
    await opened.git.refresh(false);
    await tell(opened, call);
  };
  server.on(Git.method.resolve, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const state = await now(opened);
      const [path] = await inConflict(opened, state, [request.file]);
      await byGit(() => resolve(opened.git.repository, inRepository(opened, path), request.text));
      await resolved(opened, [path], call);
      return { message: `Resolved ${path}` };
    });
  });
  const acceptSide =
    (whose: 'yours' | 'theirs') =>
    async (
      request: { projectId: string; root: string; files: FileRef[] },
      call: Call,
    ): Promise<{ message: string }> => {
      const opened = await project(request, call);
      await own(opened, request.root);
      return inTurn(opened, async () => {
        const state = await now(opened);
        const paths = await inConflict(opened, state, request.files);
        if (!paths.length) throw new Refused('invalid', 'Select at least one file in conflict.');
        const side = sidesIn(state.operation)[whose];
        await byGit(() =>
          accept(
            opened.git.repository,
            paths.map(path => inRepository(opened, path)),
            side,
          ),
        );
        await resolved(opened, paths, call);
        return { message: `Resolved ${paths.length === 1 ? paths[0] : plural(paths.length, 'file')} with ${whose}` };
      });
    };
  server.on(Git.method.acceptYours, acceptSide('yours'));
  server.on(Git.method.acceptTheirs, acceptSide('theirs'));
  /* What the repository is in the middle of goes on, once nothing is in conflict any more, or is given up, which
     leaves everything as it was before it. A rebase that goes on can stop at its next commit: the answer says so, and
     the repository is in the middle of it still. What git refuses is said in git's words. */
  const conclude =
    (how: 'continue' | 'abort') =>
    async (request: { projectId: string; root: string }, call: Call): Promise<{ message: string }> => {
      const opened = await project(request, call);
      await own(opened, request.root);
      return inTurn(opened, async () => {
        const { disk, git } = opened;
        const before = await now(opened);
        const name = NAMED[before.operation];
        if (!name)
          throw new Refused('invalid', `The repository is in the middle of nothing: there is nothing to ${how}.`);
        const open = conflictedIn(before).length;
        if (how === 'continue' && open)
          throw new Refused(
            'invalid',
            `${plural(open, 'file')} ${open === 1 ? 'is' : 'are'} still in conflict: resolve ${open === 1 ? 'it' : 'them'} before the ${name} is continued.`,
          );
        const touched = new Set(before.changed.flatMap(pathsOf));
        const told = async (): Promise<RootRead> => {
          const state = await git.refresh(false);
          for (const file of await filesBetween(git.repository, before.head, state.head, git.root).catch(() => []))
            for (const path of pathsOf(file)) touched.add(path);
          for (const change of state.changed) for (const path of pathsOf(change)) touched.add(path);
          await workspace.opened.changed(disk.id, touched, call);
          await tell(opened, call);
          return state;
        };
        try {
          await byGit(() => going(git.repository, before.operation, how));
        } catch (error) {
          if (!(error instanceof Refused)) throw error;
          const state = await told();
          const stopped = conflictedIn(state).length;
          if (how === 'continue' && NAMED[state.operation] && stopped)
            return {
              message: `The ${name} stopped at a conflict in ${plural(stopped, 'file')}. Resolve ${stopped === 1 ? 'it' : 'them'} and continue the ${name}.`,
            };
          throw error;
        }
        await told();
        return { message: `The ${name} is ${how === 'abort' ? 'aborted' : 'concluded'}.` };
      });
    };
  server.on(Git.method.continue, conclude('continue'));
  server.on(Git.method.abort, conclude('abort'));

  /* ---- what git ignores: a line of the project's own .gitignore for one file or one folder beside the elements ---- */
  /* "Add to .gitignore" and "Remove from .gitignore" of a file beside the elements. What is written is the .gitignore
     of the project's root folder, as a command that Undo takes back; git is asked nothing but what it ignores now.
     A file git tracks is refused: a line in .gitignore does not make git ignore it. */
  server.on(Git.method.setIgnored, async (request, call) => {
    const opened = await project(request, call);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const owner = disk.node(request.ownerId);
      if (!owner) throw new Refused('gone', 'That file is of an item that is no longer there.');
      const link = owner.linked ? owner : owner.via;
      if (link) throw readOnly(link);
      if (!owner.found.folder) throw new Refused('invalid', `${owner.found.name} holds no files beside it.`);
      if (!request.path) throw new Refused('invalid', 'No file was named.');
      const path = inside([owner.path, request.path].filter(Boolean).join('/'));
      /* an element is committed with the project: what is ignored here is a file beside the elements */
      if (disk.at(path))
        throw new Refused('invalid', `${path} is an item of the project, and is not ignored from here.`);
      const name = nameOf(path);
      /* what git keeps for itself is no file of the project, in whatever folder it is */
      if (path.split('/').some(part => part.toLowerCase() === '.git'))
        throw new Refused('invalid', `${path} is git's own, and no file of the project.`);
      if (name === SETTINGS_FILE) throw new Refused('invalid', '.adp files are always committed.');
      const about = await stat(await disk.absolute(path)).catch(() => null);
      if (!about) throw new Refused('gone', `${path} is not there any more.`);
      const ignored = ignoredIn(state.ignored, path);
      const kept = await readFile(await disk.absolute(IGNORE_FILE)).catch(() => null);
      const text = kept?.toString('utf8') ?? '';
      let next: string;
      if (request.ignored) {
        if (ignored) throw new Refused('invalid', `git ignores ${path} already.`);
        const untracked = state.changed.some(
          change => change.path === path && change.state === ChangeState.UNVERSIONED,
        );
        if (!about.isDirectory() && !untracked)
          throw new Refused(
            'invalid',
            `git tracks ${path}. A line in .gitignore does not make git ignore a file it tracks.`,
          );
        next = added(text, lineOf(path, about.isDirectory()));
      } else {
        if (!ignored) throw new Refused('invalid', `git does not ignore ${path}.`);
        if (name === USER_SETTINGS_FILE || name === PREVIEW_FILE)
          throw new Refused('invalid', `${name} is one person's own, and is never committed.`);
        const without = removed(text, path);
        if (without === null)
          throw new Refused(
            'invalid',
            `No line of .gitignore names ${path} alone. A line that names more than it ignores it, and is changed by hand.`,
          );
        next = without;
      }
      await carryOut(
        workspace,
        opened,
        call,
        request.ignored ? `Add ${name} to .gitignore` : `Remove ${name} from .gitignore`,
        [{ do: 'write', path: IGNORE_FILE, bytes: Buffer.from(next, 'utf8'), base: kept ? versionOf(kept) : null }],
      );
      await git.refresh(false);
      await tell(opened, call);
      return {};
    });
  });
}
