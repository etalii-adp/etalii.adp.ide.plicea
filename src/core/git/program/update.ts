/* Fetch and Update Project on the real repository (FR-031; contracts/git-concepts.md, "Update Project"). A fetch asks
   the remotes and takes nothing in. An update takes in what the branch that is followed has: merged into the branch
   that is checked out, with the commits that were not pushed rebased on top of it, or, as "Reset to the Remote
   Branch", with the branch made as the remote has it. Setting the local changes aside and putting them back is the
   shelf's, and whoever calls this does it around the update.

   Nothing here is a row of its own in the table of what git is asked: what came in is the log of one branch without
   another, which is what a push reads the other way round, and the files that are another now are the difference of
   two commits. */
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';
import { changing } from './run';
import { git } from './answers';
import { type CommitRead, type FileRead } from '../port';

export type { CommitRead, FileRead } from '../port';

/* asks the remotes what they have, and takes nothing in; a branch that is gone there is gone here as a remote one */
export function fetch(repository: string): Promise<void> {
  return changing(repository, async () => {
    await git().fetch(repository, '');
  });
}

/* the commits one branch has and another has not, the newest first */
export async function commitsOf(repository: string, without: string, branch: string): Promise<CommitRead[]> {
  return git().outgoing(repository, without, branch);
}

/* The files of a folder of the repository that are another between two commits, each by its path from that folder.
   `root` is the folder from the repository's, with / between its folders, and empty for the repository's own. */
export async function filesBetween(repository: string, from: string, to: string, root: string): Promise<FileRead[]> {
  const inside = root ? root + '/' : '';
  const within = (path: string | undefined): string | undefined =>
    path?.startsWith(inside) ? path.slice(inside.length) : undefined;
  return (await git().diff(repository, from, to, root)).flatMap((file): FileRead[] => {
    const path = within(file.path);
    if (path === undefined) {
      return [];
    }
    const previous = within(file.previous);
    return [{ path, state: file.state, ...(previous === undefined ? {} : { previous }) }];
  });
}

/* What of the whole repository a reset to a commit would lose without a word: a tracked file that is changed and was
   not set aside, which is one outside the project's root folder, and a file git does not track where the commit has
   one. Each by its path from the repository's folder. */
export async function lostByReset(repository: string, head: string, to: string): Promise<string[]> {
  const status = await git().status(repository, '');
  const coming = new Set(
    (await git().diff(repository, head, to, ''))
      .filter(file => file.state !== ChangeState.DELETED)
      .map(file => file.path),
  );
  return status.changed
    .filter(change => change.state !== ChangeState.UNVERSIONED || coming.has(change.path))
    .map(change => change.path);
}

export type Taking = 'merge' | 'rebase' | 'reset';
/* Takes in what a branch of a remote has: `upstream` is its name here, as origin/main, and `hash` the commit it is
   at. Where git stops at a conflict or refuses, its own words are what is thrown, and the repository says by itself
   whether it is in the middle of something. */
export function take(repository: string, how: Taking, upstream: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    if (how === 'merge') {
      await git().merge(repository, upstream);
    } else if (how === 'rebase') {
      await git().rebase(repository, upstream);
    } else {
      await git().reset(repository, 'hard', hash);
    }
  });
}
