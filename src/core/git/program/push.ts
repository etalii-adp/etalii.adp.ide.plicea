/* Push on the real repository (FR-032, FR-037; contracts/git-concepts.md, "Push"). What a push would send is read
   first, commit by commit with the files of the project each changed, so that a person sees it before it goes. The
   push itself sends the branch that is checked out to the branch it follows, makes that branch on the remote where
   there is none and follows it from then on, and writes over what the remote has only with a lease: never over what
   somebody pushed there since the last fetch.

   The program asks for no password and no token, and has no call that takes one: the remote is spoken to by the
   person's own git, with what its credential helper and the SSH agent hold, as in a terminal. Where the remote
   refuses, its own words are what is thrown.

   Nothing here is a row of its own in the table of what git is asked: the commits are the log of one branch without
   another, the files of a commit the difference of it and its parent, and the push the two rows the table has for
   it. */
import { PROTECTED_BRANCHES } from '../../storage/changes';
import { RefKind } from '../../storage/gen/adp/storage/v1/git_pb';
import { changing } from './run';
import type { RootRead } from './status';
import { commitsOf, filesBetween, type CommitRead, type FileRead } from './update';
import { git } from './answers';
import type { Within } from './within';
import { nth } from '../../platform/present';

/* the tree with no file in it, as every git has it: what a commit without a parent is compared with */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
/* the remote a branch is pushed to where the repository names none it follows */
const DEFAULT_REMOTE = 'origin';
/* the branches nobody writes over: "Force Push" is not offered for them, and refused */
export const isProtected = (branch: string): boolean => PROTECTED_BRANCHES.includes(branch);
/* the most commits that are listed where a branch goes to a remote that has no branch yet */
const MOST = 1000;
/* how many branches of a remote a new branch is compared with, and how many commits are asked for their files at once */
const COMPARED = 8;
const AT_ONCE = 8;

/* where a push of the branch that is checked out goes */
export interface Target {
  remote: string;
  /* the branch there */
  branch: string;
  /* that branch by its name here, as origin/main */
  tracking: string;
  /* whether the remote has it, as far as the last fetch said */
  exists: boolean;
}
const branchesOf = (state: RootRead, remote: string): string[] =>
  state.refs
    .filter(ref => ref.kind === RefKind.REMOTE && ref.name.startsWith(remote + '/') && !ref.name.endsWith('/HEAD'))
    .map(ref => ref.name);
/* The branch that is followed, where one is; otherwise a branch of the same name on the remote the repository has
   branches of, or on origin where it has none yet, or the remote it has where that is not origin. */
export function targetOf(state: RootRead): Target {
  const cut = state.upstream.indexOf('/');
  const fetched = state.refs.filter(ref => ref.kind === RefKind.REMOTE).map(ref => ref.name.split('/', 1)[0]);
  const known = fetched.length ? fetched : state.remotes.map(remote => remote.name);
  const remote =
    cut > 0
      ? state.upstream.slice(0, cut)
      : known.includes(DEFAULT_REMOTE)
        ? DEFAULT_REMOTE
        : (known[0] ?? DEFAULT_REMOTE);
  const branch = cut > 0 ? state.upstream.slice(cut + 1) : state.branch;
  const tracking = `${remote}/${branch}`;
  return { remote, branch, tracking, exists: branchesOf(state, remote).includes(tracking) };
}

/* a commit that goes out, with the files of the project's root folder it changed, each by its path from there */
export interface Going {
  commit: CommitRead;
  files: FileRead[];
}
/* The commits a push would send, the newest first. To a branch the remote has, they are what the branch has and that
   one has not. To a branch it does not have yet, they are what the branch has and no branch of the remote has, as
   far as those are compared: the fewest that one of them leaves; and every commit of the branch where the remote has
   no branch at all. */
export async function outgoing(repository: string, state: RootRead, target: Target, root: Within): Promise<Going[]> {
  let commits: CommitRead[];
  if (target.exists) {
    commits = await commitsOf(repository, target.tracking, state.branch);
  } else {
    const first = ['main', 'master', 'develop'].map(name => `${target.remote}/${name}`);
    const others = branchesOf(state, target.remote)
      .sort((a, b) => Number(first.includes(b)) - Number(first.includes(a)) || a.localeCompare(b))
      .slice(0, COMPARED);
    if (others.length) {
      const left = await Promise.all(others.map(other => commitsOf(repository, other, state.branch)));
      commits = left.reduce((fewest, one) => (one.length < fewest.length ? one : fewest), nth(left, 0));
    } else {
      commits = await git().log(repository, MOST, 0, state.branch, '');
    }
  }
  const going: Going[] = [];
  for (let at = 0; at < commits.length; at += AT_ONCE) {
    going.push(
      ...(await Promise.all(
        commits.slice(at, at + AT_ONCE).map(async commit => ({
          commit,
          files: await filesBetween(repository, commit.parents[0] ?? EMPTY_TREE, commit.hash, root),
        })),
      )),
    );
  }
  return going;
}
/* the commits a branch of the remote has and the branch that is checked out has not */
export const missing = async (repository: string, state: RootRead, target: Target): Promise<number> =>
  (await commitsOf(repository, state.branch, target.tracking)).length;

/* Sends the branch that is checked out. A branch that follows none is pushed with the branch it makes or finds on
   the remote set as the one it follows. force writes over what the remote has, with a lease: git refuses where the
   remote is not as the last fetch left it. */
export function push(repository: string, state: RootRead, target: Target, force: boolean): Promise<void> {
  return changing(repository, async () => {
    if (!state.upstream) {
      await git().pushNew(repository, target.remote, state.branch);
    } else {
      await git().push(repository, target.remote, state.branch, target.branch, force);
    }
  });
}
