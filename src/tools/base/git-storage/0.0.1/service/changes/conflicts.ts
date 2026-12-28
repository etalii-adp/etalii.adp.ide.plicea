/* Conflicts: their sides, resolving them, and concluding or giving up what stopped at them, as the program answers it: a part of the git store (context.ts). */
import { Refused, plural } from '../../../../../ide/ide-hierarchy/0.0.1/service/public';
import { Git, type FileRef } from '../../../../../../core/storage/gen/adp/storage/v1/git_pb';
import {
  accept,
  conflictOf,
  going,
  resolve,
  sidesIn,
  type Side,
  type RootRead,
  filesBetween,
} from '../../../../../ide/ide-git/0.0.1/service/public';
import { NAMED, inRoot, pathsOf, pathOf } from '../context';
import type { GitContext } from '../steps/steps';
import { conflictedIn, inTurn, type Call, type Opened } from '../host';
import { leading } from '../../../../../../core/platform/present';

/* Has the server answer the calls of git about conflicts: which files are in conflict, their sides, and how each is
   settled. */
export function serveConflicts(context: GitContext): void {
  const { workspace, server, tell, project, own, now, byGit } = context;
  /* The files a page names that git says are in conflict at this moment, each by its path from the project's root
     folder. A file that is in no conflict, or no longer, is refused: nothing else is read or written here. */
  const inConflict = async (
    opened: Opened,
    state: RootRead,
    files: ReadonlyArray<FileRef | undefined>,
  ): Promise<string[]> => {
    const { disk } = opened;
    await disk.levelsRead();
    const conflicted = new Set(conflictedIn(state));
    const paths = files.map(file => {
      const path = file?.itemId ? pathOf(disk, file).replace(/\/$/, '') : (file?.path ?? '');
      if (!path) {
        throw new Refused('invalid', 'No file was named.');
      }
      if (!conflicted.has(path)) {
        throw new Refused('gone', `${path} is not in conflict.`);
      }
      return path;
    });
    return [...new Set(paths)];
  };
  /* the sides of a file in conflict, and the file as it is on disk */
  server.on(
    Git.method.conflict,
    async (request, call) => {
      const opened = await project(request, call);
      await own(opened, request.root);
      const state = await now(opened);
      const [path] = leading(await inConflict(opened, state, [request.file]), 1);
      const read = await byGit(() => conflictOf(opened.git.repository, inRoot(opened, path), state.operation));
      /* where one of them is not shown as text, none is */
      const notText = read.yours.notText || read.base.notText || read.theirs.notText || read.result.notText;
      const text = (side: Side): string => (notText ? '' : side.text);
      return {
        yours: text(read.yours),
        base: text(read.base),
        theirs: text(read.theirs),
        result: text(read.result),
        yoursMissing: read.yours.missing,
        baseMissing: read.base.missing,
        theirsMissing: read.theirs.missing,
        notText,
      };
    },
    true,
  );
  /* what was resolved is told: the file to every window, and what git and the error panel say of it */
  const resolved = async (opened: Opened, paths: readonly string[], call: Call): Promise<void> => {
    await workspace.opened.changed(opened.disk.id, paths, call);
    await opened.git.settled();
    await tell(opened, call);
  };
  server.on(Git.method.resolve, async (request, call) => {
    const opened = await project(request, call);
    await own(opened, request.root);
    return inTurn(opened, async () => {
      const state = await now(opened);
      const [path] = leading(await inConflict(opened, state, [request.file]), 1);
      await byGit(() => resolve(opened.git.repository, inRoot(opened, path), request.text));
      await resolved(opened, [path], call);
      return { message: `Resolved ${path}` };
    });
  });
  const acceptSide =
    (whose: 'yours' | 'theirs') =>
    async (
      request: { projectId: string; root: string; files: FileRef[] },
      call: Call,
    ): Promise<{ message: string }> => {
      const opened = await project(request, call);
      await own(opened, request.root);
      return inTurn(opened, async () => {
        const state = await now(opened);
        const paths = await inConflict(opened, state, request.files);
        if (!paths.length) {
          throw new Refused('invalid', 'Select at least one file in conflict.');
        }
        const side = sidesIn(state.operation)[whose];
        await byGit(() =>
          accept(
            opened.git.repository,
            paths.map(path => inRoot(opened, path)),
            side,
          ),
        );
        await resolved(opened, paths, call);
        return { message: `Resolved ${paths.length === 1 ? paths[0] : plural(paths.length, 'file')} with ${whose}` };
      });
    };
  server.on(Git.method.acceptYours, acceptSide('yours'));
  server.on(Git.method.acceptTheirs, acceptSide('theirs'));
  /* What the repository is in the middle of goes on, once nothing is in conflict any more, or is given up, which
     leaves everything as it was before it. A rebase that goes on can stop at its next commit: the answer says so, and
     the repository is in the middle of it still. What git refuses is said in git's words. */
  const conclude =
    (how: 'continue' | 'abort') =>
    async (request: { projectId: string; root: string }, call: Call): Promise<{ message: string }> => {
      const opened = await project(request, call);
      await own(opened, request.root);
      return inTurn(opened, async () => {
        const { disk, git } = opened;
        const before = await now(opened);
        const name = NAMED[before.operation];
        if (!name) {
          throw new Refused('invalid', `The repository is in the middle of nothing: there is nothing to ${how}.`);
        }
        const open = conflictedIn(before).length;
        if (how === 'continue' && open) {
          throw new Refused(
            'invalid',
            `${plural(open, 'file')} ${open === 1 ? 'is' : 'are'} still in conflict: resolve ${open === 1 ? 'it' : 'them'} before the ${name} is continued.`,
          );
        }
        const touched = new Set(before.changed.flatMap(pathsOf));
        const told = async (): Promise<RootRead> => {
          const state = await git.settled();
          for (const file of await filesBetween(git.repository, before.head, state.head, git.within).catch(() => [])) {
            for (const path of pathsOf(file)) {
              touched.add(path);
            }
          }
          for (const change of state.changed) {
            for (const path of pathsOf(change)) {
              touched.add(path);
            }
          }
          await workspace.opened.changed(disk.id, touched, call);
          await tell(opened, call);
          return state;
        };
        try {
          await byGit(() => going(git.repository, before.operation, how));
        } catch (error) {
          if (!(error instanceof Refused)) {
            throw error;
          }
          const state = await told();
          const stopped = conflictedIn(state).length;
          if (how === 'continue' && NAMED[state.operation] && stopped) {
            return {
              message: `The ${name} stopped at a conflict in ${plural(stopped, 'file')}. Resolve ${stopped === 1 ? 'it' : 'them'} and continue the ${name}.`,
            };
          }
          throw error;
        }
        await told();
        return { message: `The ${name} is ${how === 'abort' ? 'aborted' : 'concluded'}.` };
      });
    };
  server.on(Git.method.continue, conclude('continue'));
  server.on(Git.method.abort, conclude('abort'));
}
