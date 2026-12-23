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
export * from '../../../../../core/git/program/log';
export * from '../../../../../core/git/program/push';
export * from '../../../../../core/git/program/remotes';
export * from '../../../../../core/git/program/run';
export * from '../../../../../core/git/program/shelf';
export * from '../../../../../core/git/program/status';
export * from '../../../../../core/git/program/update';
export { inRepository } from '../../../../../core/git/program/within';
