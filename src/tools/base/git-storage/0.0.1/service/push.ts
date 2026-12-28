/* Push, as the program answers it: a part of the git store (context.ts). */
import { Git } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { isProtected, outgoing, addRemote, pushCredentials } from '../../../../ide/ide-git/0.0.1/service/public';
import { addressed, named } from './remotes';
import { commitOf, fileOf } from './context';
import type { GitContext } from './steps/steps';
import { inTurn } from './host';

/* Has the server answer the calls of git about pushing: what a push would send, and the push itself. */
export function servePush(context: GitContext): void {
  const { server, project, own, seen, now, byGit, pushing, send } = context;
  /* "Push Commits": what a push would send, commit by commit with the files of the project each changed */
  server.on(Git.method.outgoing, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const { disk, git } = opened;
    const state = await seen(opened);
    const target = pushing(state);
    const going = await byGit(() => outgoing(git.repository, state, target, git.within));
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
  /* A push of a repository with no remote may define one first (FR-015): it is added as git adds it, and the branch
     that goes there follows it. */
  server.on(Git.method.push, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const define = request.define?.name
      ? { name: named(request.define.name), address: addressed(request.define.address) }
      : null;
    return inTurn(opened, async () => {
      if (define) {
        await now(opened);
        await byGit(() => addRemote(opened.git.repository, define.name, define.address));
        await opened.git.settled();
      }
      /* the online version's token for this push (FR-020): lent to the browser's git that pushes for a visitor, never to git */
      const lending = pushCredentials();
      if (lending && request.credential) {
        const state = await now(opened);
        const target = pushing(state);
        const address = state.remotes.find(remote => remote.name === target.remote)?.address ?? '';
        await lending.lend(address, request.credential, request.remember);
      }
      try {
        return { message: (await send(opened, call, request.forceWithLease)).message };
      } finally {
        lending?.done();
      }
    });
  });
}
