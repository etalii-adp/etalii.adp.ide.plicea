/* Pushing the branch that is checked out: where it goes, and sending it (steps.ts hands them to every part of the
   git store). */
import { methodName, Refused, REJECTED, plural } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { Git, RefKind } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  isProtected,
  missing,
  push,
  targetOf,
  type Target,
  type RootRead,
  commitsOf,
  fetch,
} from '../../../../../ide/ide-git/0.0.1/service/public';
import { BY_GIT, type GitBase } from '../context';
import type { Call, Opened } from '../host';

/* The steps of git that push, which several calls share: where a push goes and how it is told. */
export function pushSteps(context: GitBase): {
  pushing: (state: RootRead) => Target;
  send: (opened: Opened, call: Call, force: boolean) => Promise<{ message: string; tracking: string }>;
} {
  const { tell, now, byGit } = context;
  /* where a push of the branch that is checked out goes */
  const pushing = (state: RootRead): Target => {
    if (!state.branch) {
      throw new Refused('invalid', 'No branch is checked out: there is nothing to push.');
    }
    return targetOf(state);
  };
  /* where a push can go at all: a repository with no remote is told to define one (FR-015) */
  const sendable = (state: RootRead): Target => {
    if (!state.remotes.length) {
      throw new Refused('invalid', 'This repository has no remote yet: define one to push to.');
    }
    return pushing(state);
  };
  /* Sends the branch that is checked out, and says in words what went. A push the remote took none of because it has
     commits that are not here is told apart from any other refusal, for which the remote's own words are the answer:
     the remote is asked what it has, as a fetch does, and where that is more than is here the push is "rejected". A
     push that writes over is not asked again that way: a fetch would make its lease good. */
  async function send(opened: Opened, call: Call, force: boolean): Promise<{ message: string; tracking: string }> {
    const { git } = opened;
    const state = await now(opened);
    const target = sendable(state);
    const { tracking } = target;
    if (force && isProtected(target.branch)) {
      throw new Refused('invalid', `${target.branch} is a protected branch: it is not force pushed.`);
    }
    const ahead = target.exists ? (await byGit(() => commitsOf(git.repository, tracking, state.branch))).length : 0;
    const over = force && target.exists ? await byGit(() => missing(git.repository, state, target)) : 0;
    if (target.exists && !ahead && !over) {
      return { message: 'Everything is up to date', tracking };
    }
    try {
      await byGit(() => push(git.repository, state, target, force));
    } catch (error) {
      if (!(error instanceof Refused) || error.code !== BY_GIT || force) {
        await git.settled();
        await tell(opened, call);
        throw error;
      }
      const fetched = await fetch(git.repository).then(
        () => true,
        () => false,
      );
      const after = await git.settled();
      await tell(opened, call);
      const there = fetched && after.refs.some(ref => ref.kind === RefKind.REMOTE && ref.name === tracking);
      const behind = there ? await missing(git.repository, after, target).catch(() => 0) : 0;
      if (!behind) {
        throw error;
      }
      throw new Refused(
        REJECTED,
        `Push of ${state.branch} was rejected: ${tracking} has ${plural(behind, 'commit')} that ${behind === 1 ? 'is' : 'are'} not here. Remote changes need to be merged before pushing.`,
        'Update Project',
        methodName(Git.method.update),
      );
    }
    await git.settled();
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
  return { pushing, send };
}
