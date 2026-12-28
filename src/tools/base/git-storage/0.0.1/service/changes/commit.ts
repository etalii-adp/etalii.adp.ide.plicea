/* Commit and rollback, as the program answers it: a part of the git store (context.ts). */
import { join } from 'node:path';
import { Refused, plural } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { ChangeState, Git } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { committedWith, addToGit, commit, rollback } from '../../../../../ide/ide-git/0.0.1/service/public';
import { ownerOf } from '../context';
import type { GitContext } from '../steps/steps';
import { accountOf, inTurn } from '../host';
import { nth } from '../../../../../../core/platform/present';

/* Has the server answer the calls of git about committing: the changes of a changelist committed, with their
   message. */
export function serveCommit(context: GitContext): void {
  const { workspace, server, listsOf, tell, project, own, now, named, byGit, send } = context;
  server.on(Git.method.commit, async (request, call) => {
    const account = accountOf(workspace, call);
    const opened = await project(request, call);
    await own(opened, request.root);
    const message = request.message.trim();
    if (!message) {
      throw new Refused('invalid', 'Write a commit message first.');
    }
    const by = await workspace.commitsAs?.(account);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (request.amend && !state.head) {
        throw new Refused('invalid', 'There is no commit to amend yet.');
      }
      if (!files.length && !request.amend) {
        throw new Refused('invalid', 'Select at least one file to commit.');
      }
      await byGit(() =>
        commit(git.repository, git.within, files, message, request.amend, join(workspace.folders.data, 'scratch'), by),
      );
      await listsOf(disk.id).change(account.id, kept => {
        committedWith(kept, message);
      });
      await git.settled();
      await tell(opened, call);
      const where = state.branch ? ` ${request.amend ? 'on' : 'to'} ${state.branch}` : '';
      const committed = request.amend
        ? `Amended the last commit${where}`
        : `Committed ${plural(files.length, 'file')}${where}`;
      if (!request.push) {
        return { message: committed };
      }
      /* "Commit and Push": the commit is made whatever the remote says, and the words say both */
      try {
        return { message: `${committed} and pushed to ${(await send(opened, call, false)).tracking}` };
      } catch (error) {
        if (error instanceof Refused) {
          throw new Refused(error.code, `${committed}. ${error.message}`, error.actionLabel, error.actionMethod);
        }
        throw error;
      }
    });
  });
  /* "Add to VCS": files git does not track are added to it. What is a change already is not named here. */
  server.on(Git.method.add, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const files = named(disk, await now(opened), request.files);
      const known = files.find(file => file.state !== ChangeState.UNVERSIONED);
      if (known) {
        throw new Refused('invalid', `${known.path} is tracked by git already.`);
      }
      if (!files.length) {
        throw new Refused('invalid', 'Select at least one file that git does not track.');
      }
      await byGit(() => addToGit(git.repository, git.within, files));
      await git.settled();
      await tell(opened, call);
      return { message: `Added ${plural(files.length, 'file')} to git` };
    });
  });
  server.on(Git.method.rollback, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const { disk, git } = opened;
      const state = await now(opened);
      const files = named(disk, state, request.files);
      if (!files.length) {
        throw new Refused('invalid', 'Select at least one file to roll back.');
      }
      /* a file git does not track has nothing to roll back; it is named only to be deleted, as a new file is */
      const untracked = files.find(file => file.state === ChangeState.UNVERSIONED);
      if (untracked && !request.deleteAdded) {
        throw new Refused('invalid', `${untracked.path} is not tracked by git: there is nothing to roll back.`);
      }
      const owners = new Set(files.map(file => ownerOf(disk, file.path)));
      await byGit(() => rollback(git.repository, git.within, files, request.deleteAdded));
      /* the files are as the last commit has them: every window is told what that changed in the project */
      await workspace.opened.changed(
        disk.id,
        files.flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])]),
        call,
      );
      await git.settled();
      await tell(opened, call);
      const [only] = owners;
      /* where every file was new and is deleted, that is what was done */
      const deleted =
        request.deleteAdded &&
        files.every(file => file.state === ChangeState.ADDED || file.state === ChangeState.UNVERSIONED);
      if (deleted) {
        return {
          message:
            files.length === 1
              ? `Deleted ${nth(files, 0).path.slice(nth(files, 0).path.lastIndexOf('/') + 1)}`
              : `Deleted ${plural(files.length, 'file')}`,
        };
      }
      return {
        message:
          only && owners.size === 1
            ? `Rolled back local changes in ${only.found.name}`
            : `Rolled back local changes in ${plural(files.length, 'file')}`,
      };
    });
  });
}
