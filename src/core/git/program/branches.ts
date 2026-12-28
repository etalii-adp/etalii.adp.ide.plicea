/* Branches on the real repository (FR-033; contracts/git-concepts.md, "Branches"): a branch made, checked out, renamed
   and deleted, a tag or a commit checked out with no branch, and a branch beside the one that is checked out. Setting
   the local changes aside and putting them back around a checkout is the shelf's, and whoever calls this does it.

   Nothing here is a row of its own in the table of what git is asked: what a checkout would write over is the
   difference of two commits beside the changes, and what a branch has that another has not is the log of one without
   the other. */
import { ChangeState, RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import { rollback } from './changes/commit';
import { changing } from './run';
import type { Changed, RootRead } from './status';
import { commitsOf, filesBetween, type CommitRead, type FileRead } from './update';
import { git } from './answers';
import { inRepository, type Within } from './within';

/* where a checkout goes */
export interface Destination {
  /* the branch that is checked out then, or nothing where a tag or a commit is */
  branch: string;
  /* the tag or the commit that is checked out with no branch */
  detached: string;
  /* the commit it is at, as far as the repository names it */
  at: string;
  /* what it is called in a message */
  label: string;
}
/* A branch is checked out as itself, a branch of a remote as the branch of its name here, which git makes and has
   follow it where there is none yet, and anything else, a tag or a commit, with no branch. */
export function destinationOf(state: RootRead, ref: string): Destination {
  const named = state.refs.find(one => one.name === ref);
  if (named?.kind === RefKind.LOCAL) {
    return { branch: ref, detached: '', at: named.full, label: ref };
  }
  if (named?.kind === RefKind.REMOTE) {
    const branch = named.label;
    const here = state.refs.find(one => one.kind === RefKind.LOCAL && one.name === branch);
    return { branch, detached: '', at: (here ?? named).full, label: branch };
  }
  return { branch: '', detached: ref, at: named?.full ?? ref, label: ref };
}

/* The changes that are not committed and that a checkout would write over: the changed files of the project's root
   folder, and the files git does not track there, that are another at the commit it goes to. */
export async function inTheWay(repository: string, state: RootRead, at: string, root: Within): Promise<Changed[]> {
  if (!state.head) {
    return [];
  }
  const moving = new Set<string>();
  for (const file of await filesBetween(repository, state.head, at, root)) {
    moving.add(file.path);
    if (file.previous) {
      moving.add(file.previous);
    }
  }
  return state.changed.filter(change => moving.has(change.path) || (!!change.previous && moving.has(change.previous)));
}

/* Checks out a branch, or a commit without a branch, in a repository. */
export function checkout(repository: string, to: Destination): Promise<void> {
  return changing(repository, async () => {
    if (to.branch) {
      await git().switch(repository, to.branch);
    } else {
      await git().switchDetached(repository, to.detached);
    }
  });
}

/* Gives changes up before a checkout that is forced: a changed file is as the commit has it again, a file that was
   added is none of git's and gone, and a file git does not track is deleted. */
export async function giveUp(repository: string, root: Within, way: readonly Changed[]): Promise<void> {
  await rollback(
    repository,
    root,
    way.filter(change => change.state !== ChangeState.UNVERSIONED),
    true,
  );
  const named = inRepository(root);
  const loose = way.filter(change => change.state === ChangeState.UNVERSIONED).map(change => named(change.path));
  if (loose.length) {
    await changing(repository, async () => {
      await git().clean(repository, loose);
    });
  }
}

/* makes a branch at a branch, a tag or a commit, or at what is checked out, and checks it out where that is asked */
export function createBranch(repository: string, name: string, at: string, checkedOut: boolean): Promise<void> {
  return changing(repository, async () => {
    await git().checkName(repository, name);
    await git().branch(repository, name, at);
    if (checkedOut) {
      await git().switch(repository, name);
    }
  });
}

/* Renames a branch, refusing a name git does not take. */
export function renameBranch(repository: string, name: string, to: string): Promise<void> {
  return changing(repository, async () => {
    await git().checkName(repository, to);
    await git().branchRename(repository, name, to);
  });
}

/* deletes a branch; one with commits that are not merged only where that is said */
export function deleteBranch(repository: string, name: string, unmerged: boolean): Promise<void> {
  return changing(repository, async () => {
    await git().branchDelete(repository, name, unmerged);
  });
}

/* How many commits a branch has that are not merged: that neither what is checked out has, nor the branch it follows,
   where it follows one the repository still has. */
export async function notMerged(repository: string, state: RootRead, name: string): Promise<number> {
  const branch = state.refs.find(one => one.kind === RefKind.LOCAL && one.name === name);
  const beside = [state.branch || state.head];
  if (branch?.upstream && state.refs.some(one => one.kind === RefKind.REMOTE && one.name === branch.upstream)) {
    beside.push(branch.upstream);
  }
  const counts = await Promise.all(
    beside.filter(Boolean).map(async other => (await commitsOf(repository, other, name)).length),
  );
  return counts.length ? Math.min(...counts) : 0;
}

/* a branch, a tag or a commit beside what is checked out */
export interface Compared {
  /* the commits only the other has, and the commits only what is checked out has, the newest first */
  theirs: CommitRead[];
  ours: CommitRead[];
  /* the files of the project's root folder that are another there, each by its path from that folder */
  files: FileRead[];
}
/* How the branch that is checked out and another differ: the commits of each the other lacks, and the files that
   differ. */
export async function compare(repository: string, state: RootRead, other: string, root: Within): Promise<Compared> {
  const here = state.branch || state.head;
  const [theirs, ours, files] = await Promise.all([
    commitsOf(repository, here, other),
    commitsOf(repository, other, here),
    filesBetween(repository, here, other, root),
  ]);
  return { theirs, ours, files };
}
