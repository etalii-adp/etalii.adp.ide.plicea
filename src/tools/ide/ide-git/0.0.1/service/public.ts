/* The git of the program, as a tool's backend reaches it (etalii.adp spec 116, FR-009, part E): what git is asked and
   answers of a repository's branches, changes, changelists, shelves, history, remotes and conflicts. There is no
   second way of running git: a tool that serves git (git-storage) imports these here, of the IDE's git, and never from
   the core, which keeps them in src/core/git/program/. Like them, it runs only in the program. */
export * from '../../../../../core/git/program/branches';
export * from '../../../../../core/git/program/changelists';
export { add as addToGit, commit, rollback, untracked } from '../../../../../core/git/program/commit';
export * from '../../../../../core/git/program/conflicts';
export * from '../../../../../core/git/program/file';
export * from '../../../../../core/git/program/ignore';
export {
  PART,
  type LogAsk,
  type Drawn,
  type LogRead,
  placeOf,
  draw,
  logPart,
  type RootAsk,
  type DrawnOf,
  type LogOfRoots,
  type Reader,
  placesOf,
  partOfRoots,
} from '../../../../../core/git/program/log';
export {
  logOfRoots,
  type CommitDetailsRead,
  readCommit,
  cherryPick,
  revert,
  modeOf,
  reset,
} from '../../../../../core/git/program/log/log-of-roots';
export * from '../../../../../core/git/program/push';
export * from '../../../../../core/git/program/remotes';
export { ref, hash, rev, count, path } from '../../../../../core/git/program/run/arguments';
export {
  address,
  COMMIT_FORMAT,
  CHANGES_START,
  CHANGES_FORMAT,
  REF_FORMAT,
} from '../../../../../core/git/program/run/table';
export {
  type Ran,
  GitRefused,
  withoutSecrets,
  type GitRunner,
  gitTrace,
  gitWrites,
  gitStarts,
  type PushCredentials,
  useCredentials,
  pushCredentials,
  useGitRunner,
  runGit,
  ROWS,
  tracked,
  changesOf,
  changing,
  type GitRow,
  type RowValues,
  NO_GIT,
  tooOld,
} from '../../../../../core/git/program/run';
export * from '../../../../../core/git/program/shelf';
export {
  gitMissing,
  type GitFolders,
  foldersOf,
  type Kept,
  ownMarkOf,
  cloneRefs,
  remotesKept,
  type StatusRead,
  type Changed,
  type RefRead,
  type RemoteRead,
  type RootRead,
} from '../../../../../core/git/program/status';
export { readRoot, WatchedRoot, conflictedIn } from '../../../../../core/git/program/status/watched-root';
export * from '../../../../../core/git/program/update';
export { inRepository } from '../../../../../core/git/program/within';
