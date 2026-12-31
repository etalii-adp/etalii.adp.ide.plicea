/* What the parts of the git store share: the changelists and the shelves of the accounts of a project, what git says
   of a project as one account is told it, telling every window of it, and the project, the linked repository and the
   files a call names. Each part (read.ts, commit.ts, branches.ts and the others beside this file) is handed it. */
import type { Account, Call, DiskProject, Node, Opened, Workspace } from './host';
import type { MessageInitShape } from '@bufbuild/protobuf';
import {
  ChangeState,
  type ChangedFileSchema,
  type CommitFileSchema,
  type FileRef,
  type GitCommitSchema,
  type GitSnapshotSchema,
  type IgnoredFileSchema,
  Operation,
  UpdateHow,
  type UpdateInfoSchema,
} from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  type Changed,
  type CommitRead,
  type FileRead,
  type KeptLists,
  type KeptShelf,
  type Lists,
  type RootRead,
  type Taking,
  inRepository,
} from '../../../../ide/ide-git/0.0.1/service/public';
import { PREVIEW_FILE, Refused, USER_SETTINGS_FILE, plural } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import type { StoreServer } from '../../../../../core/platform/service/store-host';
import { nth } from '../../../../../core/platform/present';

/* a repository of a project: its own, or the one an editable link leads to */
export type GitRoot = NonNullable<Opened['git']>;
export type Snapshot = MessageInitShape<typeof GitSnapshotSchema>;
/* where each linked repository is, and its remotes, by the id of its link */
export type LinkedRemotes = Map<string, { repository: string; remotes: Array<{ name: string; address: string }> }>;
export type FileInit = MessageInitShape<typeof ChangedFileSchema>;
export type UpdateInfo = MessageInitShape<typeof UpdateInfoSchema>;
export type CommitInit = MessageInitShape<typeof GitCommitSchema>;
export type CommitFileInit = MessageInitShape<typeof CommitFileSchema>;
export type IgnoredInit = MessageInitShape<typeof IgnoredFileSchema>;

/* git refused: the message is git's own words */
export const BY_GIT = 'git';
/* how many characters of its hash a commit is named by beside a line */
export const SHORT = 7;
/* the repository has no remote, and the branch that is checked out follows no branch of one */
export const NO_REMOTE = 'no-remote';
export const NO_UPSTREAM = 'no-upstream';
/* how an update takes in what the remote has, by what a page asks */
export const TAKING: Partial<Record<UpdateHow, Taking>> = {
  [UpdateHow.MERGE]: 'merge',
  [UpdateHow.REBASE]: 'rebase',
  [UpdateHow.RESET]: 'reset',
};
/* what a repository is in the middle of, in words */
export const MIDDLE: Partial<Record<Operation, string>> = {
  [Operation.MERGE]: 'a merge',
  [Operation.REBASE]: 'a rebase',
  [Operation.CHERRY_PICK]: 'a cherry-pick',
  [Operation.REVERT]: 'a revert',
};
/* what a repository is in the middle of, as what is continued or aborted is called */
export const NAMED: Partial<Record<Operation, string>> = {
  [Operation.MERGE]: 'merge',
  [Operation.REBASE]: 'rebase',
  [Operation.CHERRY_PICK]: 'cherry-pick',
  [Operation.REVERT]: 'revert',
};
/* what a merge or a rebase that stopped at a conflict says: where it stopped, what concludes it, and where the changes
   that were set aside are */
export function stoppedAt(
  how: 'merge' | 'rebase',
  branch: string,
  other: string,
  state: RootRead,
  shelved: string[],
): string {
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
export const onShelf = (shelved: string[]): string =>
  shelved.length
    ? ` Your uncommitted changes are on the shelf as "${shelved.join('", "')}", and come back with "Unshelve".`
    : '';
/* what a cherry-pick or a revert that did not conclude says: at a conflict where it stopped, and otherwise in git's
   own words, as for a commit whose change is here already */
export function stoppedIn(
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
export const pathsOf = (file: { path: string; previous?: string | undefined }): string[] => [
  file.path,
  ...(file.previous ? [file.previous] : []),
];
/* a commit as a page is told it: the first line of its message, and its parents abbreviated as itself */
export const commitOf = (commit: CommitRead, files: CommitFileInit[] = []): CommitInit => ({
  hash: commit.short,
  fullHash: commit.hash,
  parents: commit.parents.map(parent => parent.slice(0, commit.short.length)),
  message: nth(commit.message.split('\n', 1), 0),
  author: commit.author,
  authorEmail: commit.email,
  committer: commit.committer && commit.committer !== commit.author ? commit.committer : '',
  at: commit.at,
  files,
});
export const NOBODY: Call = { id: '', user: '' };
/* a repository a link reads from a clone the program keeps: the link, and where it leads */
export type LinkedRoot = ReturnType<DiskProject['linkedRoots']>[number];
/* what the branches of the remote of such a clone start with */
export const CLONED_FROM = 'origin/';
/* sentences one after the other, as one message that ends as the others do: with no full stop */
export const sentences = (said: readonly string[]): string =>
  said
    .filter(Boolean)
    .map(one => one.replace(/\.$/, ''))
    .join('. ');
/* names in a sentence: one, two with "and", and more with commas before it */
export const listed = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');

/* the link that makes an element read-only: the one that brings it, unless that reads a folder as it is checked out */
export const readBy = (node: Node): Node | undefined => {
  const link = node.linked ? node : node.via;
  return link && !link.linked?.followed?.editable ? link : undefined;
};
/* the element a path is, or the nearest one it is in, as far as the levels were read */
export function ownerOf(disk: DiskProject, path: string): Node {
  for (let at = path; at; at = at.includes('/') ? at.slice(0, at.lastIndexOf('/')) : '') {
    const node = disk.at(at);
    if (node) {
      return node;
    }
  }
  return disk.root;
}
/* the changed files of a root that git tracks */
export const tracked = (state: RootRead): string[] =>
  state.changed.filter(change => change.state !== ChangeState.UNVERSIONED).map(change => change.path);
export const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
/* a file a commit changed as a page is told it: by its path from the project's root folder, with the item it is of */
export const fileOf = (disk: DiskProject, file: FileRead): CommitFileInit => ({
  path: file.path,
  state: file.state,
  previousPath: file.previous ?? '',
  itemId: ownerOf(disk, file.path).id,
});
/* a path of the project's root folder as its owner names it: an element that is a file by its name, and a file in an
   element that is a folder by its path from there */
export const inOwner = (owner: Node, path: string): string =>
  owner.path === path ? nameOf(path) : owner.path ? path.slice(owner.path.length + 1) : path;
/* What git ignores, as a page is told it: each under the element it is beside, by its path from there. A folder git
   ignores as a whole is said once, and a page takes what is in it as ignored too. What one person set for themselves
   is not said: a page knows that of every level. Neither is an element that is ignored itself, nor what a link
   brought, which is of another repository. */
export function ignoredOf(disk: DiskProject, state: RootRead): IgnoredInit[] {
  const said: IgnoredInit[] = [];
  for (const entry of state.ignored) {
    const path = entry.replace(/\/$/, '');
    const name = nameOf(path);
    if (name === USER_SETTINGS_FILE || name === PREVIEW_FILE) {
      continue;
    }
    const owner = ownerOf(disk, path);
    if (owner.path === path || readBy(owner)) {
      continue;
    }
    said.push({ ownerId: owner.id, path: inOwner(owner, path), ignored: true });
  }
  return said;
}
/* A file or a folder of the project as the repository of a root names it, or the folder of that root for none. One
   that is not under the link of the root is refused. */
export function inRoot({ git }: Opened, path: string): string {
  const { at } = git.within;
  if (at && path && path !== at && !path.startsWith(at + '/')) {
    throw new Refused('invalid', `${path} is not a file of that repository.`);
  }
  return inRepository(git.within)(path);
}
/* the path of the project's root folder a page names by an element and a path there */
export function pathOf(disk: DiskProject, file: FileRef): string {
  const owner = disk.node(file.itemId);
  if (!owner) {
    throw new Refused('gone', 'That file is of an item that is no longer there.');
  }
  if (!owner.found.folder) {
    return owner.path;
  }
  return owner.path ? `${owner.path}/${file.path}` : file.path;
}

/* what gitContext gives */
export interface GitBase {
  workspace: Workspace;
  server: StoreServer;
  lists: Map<string, KeptLists>;
  listsOf: (projectId: string) => KeptLists;
  shelves: Map<string, KeptShelf>;
  shelfOf: (projectId: string) => KeptShelf;
  built: (
    opened: Opened,
    account: Account,
    kept: Lists,
    states: ReadonlyMap<string, RootRead>,
    linked?: LinkedRemotes,
  ) => Snapshot;
  statesOf: (opened: Opened) => Promise<Map<string, RootRead>>;
  viewOf: (whole: Opened, id: string) => Opened | undefined;
  known: (opened: Opened) => Promise<void>;
  learned: (opened: Opened) => Promise<void>;
  snapshot: (opened: Opened, account: Account) => Promise<Snapshot>;
  tell: (one: Opened, call?: Call) => Promise<void>;
  project: (request: { projectId: string; root?: string }, call: Call) => Promise<Opened>;
  linkedRoot: (opened: Opened, root: string) => Promise<LinkedRoot>;
  linkedBy: (opened: Opened, root: string) => Promise<LinkedRoot | undefined>;
  own: (opened: Opened, root: string) => Promise<void>;
  fileUnder: (disk: DiskProject, link: Node, file: FileRead) => CommitFileInit;
  inLinked: (linked: LinkedRoot, named: string) => string;
  now: (opened: Opened) => Promise<RootRead>;
  seen: (opened: Opened) => Promise<RootRead>;
  named: (disk: DiskProject, state: RootRead, files: readonly FileRef[]) => Changed[];
  byGit: <T>(run: () => Promise<T>) => Promise<T>;
  namedBy: (disk: DiskProject, file: FileRef | undefined) => string;
  fileOfLinked: (opened: Opened, linked: LinkedRoot, file: FileRef | undefined) => string;
  tracked: (state: RootRead) => string[];
}
