/* What git says: the state, the log and the commits, read when they are asked for, as the program answers it: a part of the git store (context.ts). */
import type { MessageInitShape, MessageShape } from '@bufbuild/protobuf';
import { Refused } from '../../../../ide/ide-hierarchy/0.0.1/service/public';
import { Git, type LogRequestSchema, type LogPartSchema } from '../../../../../core/storage/gen/adp/storage/v1/git_pb';
import { logOfRoots, logPart, readCommit } from '../../../../ide/ide-git/0.0.1/service/public';
import { commitOf, CLONED_FROM, fileOf, inRoot, type LinkedRoot } from './context';
import type { GitContext } from './steps/steps';
import { accountOf, type Opened } from './host';
import { nth } from '../../../../../core/platform/present';

/* Has the server answer the calls of git that read: the state of a project and of the repositories it links. */
export function serveRead(context: GitContext): void {
  const {
    workspace,
    server,
    snapshot,
    project,
    linkedBy,
    fileUnder,
    inLinked,
    seen,
    byGit,
    namedBy,
    commitAt,
    statesOf,
  } = context;
  /* What is read is asked of git at that moment, which is what "Refresh" asks for: a change no watcher told of shows,
     and every window that has the project open is told of it. */
  server.on(
    Git.method.read,
    async (request, call) => {
      const opened = await project(request, call);
      await Promise.all([opened.git, ...opened.roots.values()].map(root => root.refresh()));
      return snapshot(opened, accountOf(workspace, call));
    },
    true,
  );
  /* A part of the log of every root in one list (FR-041; contracts/git-concepts.md, "Several repositories"): the
     project's own repository first among the roots, then each linked one in the order the roots are told in, and the
     commits the newest first whichever root they are of. A file the log is kept to is of one repository: under a link
     of the one the link reads, and otherwise of the project's own. A folder has the linked repositories in it with
     it, and a link is both: a folder of the project, and what its repository has. A root git cannot be asked of has
     no commit. The next part is asked with the roots this one was read of before
     where it goes on: once a link is new, gone or in another place, it is not the next part of this log any more. */
  const logOfEvery = async (
    opened: Opened,
    request: MessageShape<typeof LogRequestSchema>,
  ): Promise<MessageInitShape<typeof LogPartSchema>> => {
    const { disk, git } = opened;
    await disk.levelsRead();
    const state = await git.state();
    /* the roots beside the project's own: the clones the program keeps, and the folders that are checked out */
    const own = disk.ownRoots();
    const states = await statesOf(opened);
    const linked = [...disk.linkedRoots(), ...own];
    const readable = (one: LinkedRoot): boolean => !own.includes(one) || !!states.get(one.link.id)?.head;
    const of = linked.map(one => one.link.id).join('.') + '/';
    if (request.after && !request.after.startsWith(of)) {
      throw new Refused('invalid', 'That is not where a part of this log ends.');
    }
    const file = namedBy(disk, request.file);
    const under = linked.find(one => file.startsWith(one.link.path + '/'));
    const part = await byGit(() =>
      logOfRoots(
        [
          state.unavailable || !state.head || under
            ? null
            : {
                repository: git.repository,
                from: request.branch.trim(),
                within: inRoot(opened, file),
              },
          ...linked.map(one =>
            readable(one) &&
            (under ? one === under : !file || one.link.path === file || one.link.path.startsWith(file + '/'))
              ? { repository: one.followed.tree, from: 'HEAD', within: inLinked(one, under ? file : '') }
              : null,
          ),
        ],
        {
          author: request.author,
          text: request.text,
          since: request.since,
          after: request.after.slice(of.length),
          limit: request.limit,
        },
      ),
    );
    if (!part) {
      throw new Refused('invalid', 'That is not where a part of this log ends.');
    }
    return {
      commits: part.commits.map(commit => ({
        ...commitOf(commit),
        root: commit.root ? nth(linked, commit.root - 1).link.id : '',
        lane: commit.lane,
        parentLanes: commit.parentLanes,
      })),
      next: part.next && of + part.next,
    };
  };
  /* A part of the log, the newest first: of every branch and tag, or of the one that is named, and kept to the
     commits of a file or an item's folder, of an author, with a text, or since a moment. A repository git cannot be
     asked of, or with no commit yet, has none. */
  server.on(
    Git.method.log,
    async (request, call) => {
      const opened = await project(request, call);
      const { disk, git } = opened;
      if (request.everyRoot) {
        return logOfEvery(opened, request);
      }
      const linked = await linkedBy(opened, request.root);
      if (!linked) {
        const state = await git.state();
        if (state.unavailable || !state.head) {
          return {};
        }
        await disk.levelsRead();
      }
      /* an item is its file, or its folder where it is one */
      const file = namedBy(disk, request.file);
      /* the log of a linked repository is that of the project the link leads to, as the branch or the tag it follows
         has it: what the work tree the program keeps of it is at */
      const part = await byGit(() =>
        logPart(linked ? linked.followed.tree : git.repository, {
          from: linked ? 'HEAD' : request.branch.trim(),
          within: linked ? inLinked(linked, file) : inRoot(opened, file),
          author: request.author,
          text: request.text,
          since: request.since,
          after: request.after,
          limit: request.limit,
        }),
      );
      if (!part) {
        throw new Refused('invalid', 'That is not where a part of this log ends.');
      }
      return {
        commits: part.commits.map(commit => ({
          ...commitOf(commit),
          root: request.root,
          lane: commit.lane,
          parentLanes: commit.parentLanes,
        })),
        next: part.next,
      };
    },
    true,
  );
  server.on(
    Git.method.readCommit,
    async (request, call) => {
      const opened = await project(request, call);
      const linked = await linkedBy(opened, request.root);
      if (linked) {
        const { link, followed } = linked;
        const found = await byGit(() => readCommit(followed.tree, request.hash.trim(), followed.root));
        if (!found) {
          throw new Refused('unknown', `There is no commit ${request.hash} here.`);
        }
        return {
          commit: commitOf(found.commit),
          fullMessage: found.commit.message,
          files: found.files.map(file => fileUnder(opened.disk, link, file)),
          /* the clone has the branches of where it was cloned from as those of its remote */
          branches: found.branches.flatMap(name =>
            name.startsWith(CLONED_FROM) ? [name.slice(CLONED_FROM.length)] : [],
          ),
        };
      }
      await seen(opened);
      const found = await commitAt(opened, request.hash);
      await opened.disk.levelsRead();
      return {
        commit: commitOf(found.commit),
        fullMessage: found.commit.message,
        files: found.files.map(file => fileOf(opened.disk, file)),
        branches: found.branches,
      };
    },
    true,
  );
}
