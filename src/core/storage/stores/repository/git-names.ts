/* How Git's own names of changes and ways become those of the storage. */
import {
  ChangeState,
  type CommitFile,
  type GitCommit,
  type GitSnapshot,
  Operation,
  RefKind,
  ResetMode,
  UpdateHow,
} from '../../gen/adp/storage/v1/git_pb';
import type { FileNamed, FileOf, Vcs } from '../../views';
import type { GitRef, Outgoing, ResetWay, UpdateWay } from '../../views/git';

const VCS: Partial<Record<ChangeState, Vcs>> = {
  [ChangeState.MODIFIED]: 'M',
  [ChangeState.ADDED]: 'A',
  [ChangeState.DELETED]: 'D',
  [ChangeState.RENAMED]: 'R',
  [ChangeState.UNVERSIONED]: 'U',
  [ChangeState.CONFLICTED]: 'C',
};
export const vcs = (state: ChangeState): Vcs | undefined => VCS[state];
export const kinds: Record<number, GitRef['kind']> = {
  [RefKind.LOCAL]: 'local',
  [RefKind.REMOTE]: 'remote',
  [RefKind.TAG]: 'tag',
};
export const HOW: Record<UpdateWay, UpdateHow> = {
  merge: UpdateHow.MERGE,
  rebase: UpdateHow.REBASE,
  reset: UpdateHow.RESET,
};
export const MODES: Record<ResetWay, ResetMode> = {
  soft: ResetMode.SOFT,
  mixed: ResetMode.MIXED,
  hard: ResetMode.HARD,
};
export const OPERATIONS: Partial<Record<Operation, string>> = {
  [Operation.MERGE]: 'Merging',
  [Operation.REBASE]: 'Rebasing',
  [Operation.CHERRY_PICK]: 'Cherry-picking',
  [Operation.REVERT]: 'Reverting',
};

/* what the project's own repository is called beside those of its links */
export const OWN_NAME = 'This repository';
/* what shows in place of what git says until it said it */
export const READING = 'Reading what git says of the project';
export const remoteOf = ({
  name,
  address,
  pushAddress,
  followedBy,
}: GitSnapshot['roots'][number]['remotes'][number]): {
  name: string;
  address: string;
  pushAddress: string;
  followedBy: string[];
} => ({
  name,
  address,
  pushAddress,
  followedBy,
});
/* a file as the storage is asked for it: of an item, or by its path from the project's root folder */
export const fileRef = (file: FileNamed): { itemId: string; path: string } =>
  'item' in file ? named(file) : { itemId: '', path: file.path };
export const named = (file: FileOf): { itemId: string; path: string } => ({ itemId: file.item.id, path: file.file });
export const changed = (file: CommitFile): { path: string; vcs: Vcs } => ({
  path: file.path,
  vcs: vcs(file.state) ?? 'M',
});
/* a commit with the files of the project it changed, as a list of what goes out or of what a branch has shows it */
export const sent = (commit: GitCommit): Outgoing['commits'][number] => ({
  hash: commit.hash,
  message: commit.message,
  author: commit.author,
  at: new Date(commit.at),
  files: commit.files.map(changed),
});
