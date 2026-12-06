/* Push, as the program answers it: a part of the git store (context.ts). */
import { Git } from '../../../src/storage/gen/adp/storage/v1/git_pb';
import { isProtected, outgoing } from '../../git/push';
import { inTurn } from '../history';
import { commitOf, fileOf } from './context';
import type { GitContext } from './steps';

export function servePush(context: GitContext): void {
  const { server, project, own, seen, byGit, pushing, send } = context;
  /* "Push Commits": what a push would send, commit by commit with the files of the project each changed */
  server.on(Git.method.outgoing, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    const { disk, git } = opened;
    const state = await seen(opened);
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
  server.on(Git.method.push, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => ({ message: (await send(opened, call, request.forceWithLease)).message }));
  });
}
