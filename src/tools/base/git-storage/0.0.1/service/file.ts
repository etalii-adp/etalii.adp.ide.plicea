/* A file: its difference, its history and who changed each line, as the program answers it: a part of the git store (context.ts). */
import { Refused } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { Git, type FileRef } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { annotate, diffOf, historyOf, type DiffRead } from '../../../../ide/ide-git/0.0.1/service/public';
import { SHORT, commitOf, inRoot, pathOf } from './context';
import type { GitContext } from './steps/steps';
import type { Opened } from './host';

/* Has the server answer the calls of git about one file: its text at a commit, its history and its blame. */
export function serveFile(context: GitContext): void {
  const { server, project, linkedBy, inLinked, seen, byGit, fileOfLinked } = context;

  /* The file a page names, by its path from the repository's folder: an item that is a file, a file in an item that
     is a folder, or a path from the project's root folder with no item, as for a file whose item is gone. */
  const fileIn = async (opened: Opened, file: FileRef | undefined): Promise<string> => {
    if (file?.itemId) {
      await opened.disk.levelsRead();
    }
    const path = file?.itemId ? pathOf(opened.disk, file).replace(/\/$/, '') : (file?.path ?? '');
    if (!path) {
      throw new Refused('invalid', 'No file was named.');
    }
    return inRoot(opened, path);
  };
  server.on(
    Git.method.diff,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      const { git } = opened;
      const sides = async (): Promise<DiffRead> => {
        if (linked) {
          /* what is on disk there is the work tree the program keeps, which is at the commit of the link */
          const { tree, commit } = linked.followed;
          const file = fileOfLinked(opened, linked, request.file);
          const previous = request.previousPath ? inLinked(linked, request.previousPath) : '';
          return byGit(() =>
            diffOf(tree, file, request.from.trim(), request.to.trim(), previous, commit, linked.followed.root),
          );
        }
        const state = await seen(opened);
        const file = await fileIn(opened, request.file);
        const previous = request.previousPath ? inRoot(opened, request.previousPath) : '';
        return byGit(() =>
          diffOf(git.repository, file, request.from.trim(), request.to.trim(), previous, state.head, git.root),
        );
      };
      const { before, after } = await sides();
      /* where one side is not shown as text, neither is */
      const notText = before.notText || after.notText;
      return {
        before: notText ? '' : before.text,
        after: notText ? '' : after.text,
        beforeMissing: before.missing,
        afterMissing: after.missing,
        notText,
      };
    },
    true,
  );
  server.on(
    Git.method.fileHistory,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      const state = linked ? undefined : await seen(opened);
      const file = linked ? fileOfLinked(opened, linked, request.file) : await fileIn(opened, request.file);
      if (state && !state.head) {
        return {};
      }
      const part = await byGit(() =>
        historyOf(linked ? linked.followed.tree : opened.git.repository, file, request.after, request.limit),
      );
      if (!part) {
        throw new Refused('invalid', 'That is not where a part of this history ends.');
      }
      return {
        commits: part.commits.map(commit => ({
          ...commitOf(commit),
          lane: commit.lane,
          parentLanes: commit.parentLanes,
        })),
        next: part.next,
      };
    },
    true,
  );
  server.on(
    Git.method.annotate,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      if (!linked) {
        await seen(opened);
      }
      const file = linked ? fileOfLinked(opened, linked, request.file) : await fileIn(opened, request.file);
      const lines = await byGit(() => annotate(linked ? linked.followed.tree : opened.git.repository, file));
      return { lines: lines.map(line => ({ ...line, hash: line.hash.slice(0, SHORT) })) };
    },
    true,
  );
}
