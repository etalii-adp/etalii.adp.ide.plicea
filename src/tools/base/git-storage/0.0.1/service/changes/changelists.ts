/* Changelists: a person's own, so only what that person is told changes, as the program answers it: a part of the git store (context.ts). */
import { ChangeState, Git } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import type { prune } from '../../../../../ide/ide-git/0.0.1/service/public';
import { add, move, remove, rename, setActive, type RootRead } from '../../../../../ide/ide-git/0.0.1/service/public';
import { tracked } from '../context';
import type { GitContext } from '../steps/steps';
import { accountOf, type Call, type DiskProject } from '../host';
import { nth } from '../../../../../../core/platform/present';

/* Has the server answer the calls of git about changelists: make, rename, remove and move changes between them. */
export function serveChangelists(context: GitContext): void {
  const { workspace, server, listsOf, tell, project, named, statesOf } = context;
  const changeLists = async <T>(
    request: { projectId: string },
    call: Call,
    change: (kept: Parameters<typeof prune>[0], state: RootRead, disk: DiskProject) => T,
  ): Promise<T> => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    /* a changelist holds changes of whichever repository of the project they are of */
    const states = [...(await statesOf(opened)).values()];
    const state = { ...nth(states, 0), changed: states.flatMap(one => one.changed) };
    const done = await listsOf(opened.disk.id).change(account.id, kept => change(kept, state, opened.disk));
    await tell(opened, call);
    return done;
  };
  server.on(Git.method.addChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => add(kept, request.name, request.active, tracked(state)));
    return {};
  });
  server.on(Git.method.renameChangelist, async (request, call) => {
    await changeLists(request, call, kept => {
      rename(kept, request.id, request.name);
    });
    return {};
  });
  server.on(Git.method.removeChangelist, async (request, call) => {
    await changeLists(request, call, kept => {
      remove(kept, request.id);
    });
    return {};
  });
  server.on(Git.method.setActiveChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state) => {
      setActive(kept, request.id, tracked(state));
    });
    return {};
  });
  server.on(Git.method.moveToChangelist, async (request, call) => {
    await changeLists(request, call, (kept, state, disk) => {
      move(
        kept,
        named(disk, state, request.files)
          .filter(change => change.state !== ChangeState.UNVERSIONED)
          .map(change => change.path),
        request.changelist,
      );
    });
    return {};
  });
}
