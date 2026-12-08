/* Changelists: a person's own, so only what that person is told changes, as the program answers it: a part of the git store (context.ts). */
import type { Call } from '../../service/backends/common/server/core';
import { ChangeState, Git } from '../../storage/gen/adp/storage/v1/git_pb';
import { add, move, prune, remove, rename, setActive } from '../program/changelists';
import type { RootRead } from '../program/status';
import type { DiskProject } from '../../service/workspace/project';
import { accountOf } from '../../service/workspace/stores/shared';
import type { GitContext } from './steps';

export function serveChangelists(context: GitContext): void {
  const { workspace, server, listsOf, tell, project, named, tracked } = context;
  const changeLists = async <T>(
    request: { projectId: string },
    call: Call,
    change: (kept: Parameters<typeof prune>[0], state: RootRead, disk: DiskProject) => T,
  ): Promise<T> => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const state = await opened.git.state();
    const done = await listsOf(opened.disk.id).change(account.id, kept => change(kept, state, opened.disk));
    await tell(opened, call);
    return done;
  };
  server.on(Git.method.addChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => add(kept, request.name, request.active, tracked(state)));
    return {};
  });
  server.on(Git.method.renameChangelist, async (request, call) => {
    await changeLists(request, call, kept => rename(kept, request.id, request.name));
    return {};
  });
  server.on(Git.method.removeChangelist, async (request, call) => {
    await changeLists(request, call, kept => remove(kept, request.id));
    return {};
  });
  server.on(Git.method.setActiveChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => setActive(kept, request.id, tracked(state)));
    return {};
  });
  server.on(Git.method.moveToChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state, disk) =>
      move(
        kept,
        named(disk, state, request.files)
          .filter(change => change.state !== ChangeState.UNVERSIONED)
          .map(change => change.path),
        request.changelist,
      ),
    );
    return {};
  });
}
