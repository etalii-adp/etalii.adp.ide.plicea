/* The shelf: a person's own, as the changelists are, as the program answers it: a part of the git store (context.ts). */
import { Refused, plural } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ChangeState, Git } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { shelvedOf } from '../../../../ide/ide-git/0.0.1/service/public';
import { BY_GIT, pathsOf } from './context';
import type { GitContext } from './steps/steps';
import { accountOf, inTurn } from './host';

/* Has the server answer the calls of git about the shelf: changes put aside and brought back. */
export function serveShelf(context: GitContext): void {
  const { workspace, server, shelfOf, tell, project, own, now, named, setAside, shelvedIn, bringBack, cameBack } =
    context;
  server.on(
    Git.method.readShelf,
    async (request, call) => {
      const account = accountOf(workspace, call);
      const opened = await project(request, call);
      const shelf = await shelfOf(opened.disk.id).of(account.id);
      return {
        shelved: shelf.shelved.map(one => ({
          id: one.id,
          name: one.name,
          at: one.at,
          deleted: one.deleted,
          files: one.files.map(file => ({ path: file.path, state: file.state })),
        })),
      };
    },
    true,
  );
  server.on(Git.method.shelve, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (!files.length) {
        throw new Refused('invalid', 'Select at least one file to shelve.');
      }
      const conflicted = files.find(file => file.state === ChangeState.CONFLICTED);
      if (conflicted) {
        throw new Refused('invalid', `${conflicted.path} is in conflict: resolve it before it is shelved.`);
      }
      const name = request.name.trim() || 'Changes';
      const shelved = await setAside(opened, account, files, name);
      if (!shelved) {
        throw new Refused('invalid', 'There is nothing to shelve in these files.');
      }
      await workspace.opened.changed(disk.id, shelved.files.flatMap(pathsOf), call);
      await git.settled();
      await tell(opened, call);
      return { message: `Shelved ${plural(shelved.files.length, 'file')} as ${name}` };
    });
  });
  server.on(Git.method.unshelve, async (request, call) => {
    const account = accountOf(workspace, call);
    const whole = await project(request, call);
    return inTurn(whole, async () => {
      const opened = shelvedIn(whole, shelvedOf(await shelfOf(whole.disk.id).of(account.id), request.id));
      const { disk, git } = opened;
      await now(opened);
      const done = await bringBack(opened, account, request.id, request.paths, request.changelist, request.remove);
      /* nothing came back: git's words of the first file say why */
      if (!done.applied.length) {
        throw new Refused(BY_GIT, done.failed[0]?.words ?? 'Nothing was unshelved.');
      }
      await workspace.opened.changed(disk.id, done.applied.flatMap(pathsOf), call);
      await git.settled();
      await tell(opened, call);
      return { message: `Unshelved ${plural(done.applied.length, 'file')}${cameBack(done)}` };
    });
  });
  /* "Delete": a shelved change is listed as deleted first, and deleted for good from there */
  server.on(Git.method.dropShelved, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    const kept = shelfOf(opened.disk.id);
    const forGood = await kept.change(account.id, shelf => {
      const one = shelvedOf(shelf, request.id);
      if (!one.deleted) {
        one.deleted = true;
        return false;
      }
      shelf.shelved = shelf.shelved.filter(other => other !== one);
      return true;
    });
    if (forGood) {
      await kept.forget(account.id, request.id);
    }
    return {};
  });
  server.on(Git.method.restoreShelved, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await shelfOf(opened.disk.id).change(account.id, shelf => {
      shelvedOf(shelf, request.id).deleted = false;
    });
    return {};
  });
}
