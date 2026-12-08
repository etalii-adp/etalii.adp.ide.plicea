/* The calls of the Git store that are of one file: both of its texts between two commits or beside the file as it is
   now, the commits that changed it, and for each of its lines the commit that changed it last. There is no repository
   here, and no file behind a commit: a commit says which items it touched, and no more. What is answered is drawn
   from that alone, so that it stays the same however often it is asked: each commit that touched an item wrote a
   share of the lines its file has, the oldest the first lines, and a change that is not committed wrote the last. */
import { clone } from '@bufbuild/protobuf';
import { Refused } from '../../storage/backend';
import {
  ChangeState,
  Git,
  GitCommitSchema,
  type FileRef,
  type GitCommit,
} from '../../storage/gen/adp/storage/v1/git_pb';
import type { Item } from '../../storage/gen/adp/storage/v1/solution_pb';
import type { ProjectState, World } from '../../service/backends/common/server/core';
import { startFile, writtenFile } from '../../service/backends/common/server/files';
import { behind, commitAt, headOf } from '../../service/backends/common/server/graph';
import { filesOf, itemOf, ownRoot, startText, subtree, textNow } from '../../service/backends/common/server/project';

/* how many commits a part of a history holds where nobody says */
const PART = 200;
/* the code of what git itself refuses, as the program on a real repository has it */
const BY_GIT = 'git';

/* fromRoot says where a file of an item is, from the project's root folder */
export function serveGitFiles(
  world: World,
  fromRoot: (state: ProjectState, itemId: string, path: string) => string,
): void {
  /* The file a page names: of an item, where the path is its file there or nothing for the file the item is kept in,
     or by its path from the project's root folder, as a file of a commit is named. */
  const named = (state: ProjectState, file: FileRef | undefined): { item: Item; path: string } => {
    if (file?.itemId) {
      const item = itemOf(state, file.itemId);
      return { item, path: file.path || (filesOf(world, state, item)[0] ?? '') };
    }
    for (const item of state.items.values())
      for (const path of filesOf(world, state, item))
        if (fromRoot(state, item.id, path) === file?.path) return { item, path };
    throw new Refused(
      file?.path ? 'gone' : 'invalid',
      file?.path ? 'That file is no longer there.' : 'No file was named.',
    );
  };
  /* the lines of a text; a text that ends with a line feed has no line after it */
  const lines = (text: string): string[] => {
    const all = text.split('\n');
    if (all.at(-1) === '') all.pop();
    return all;
  };
  const whole = (some: readonly string[]): string => (some.length ? some.join('\n') + '\n' : '');

  /* A file as its commits made it. `touching` are the commits behind what is checked out that touched its item, the
     oldest first; `known` says that the file was there before them, as one the first of them changed was, and one no
     commit of the log touched; `made` are the lines the commits made, and `now` the lines the file has. */
  interface Drawn {
    item: Item;
    path: string;
    touching: GitCommit[];
    known: boolean;
    made: readonly string[];
    now: readonly string[];
    notText: string;
    /* true while the last of its lines are a change that is not committed: one the example starts with, as a text
       that was changed here is beside what the commits made as a whole */
    pending: boolean;
    /* true where the file is in no commit yet */
    fresh: boolean;
  }
  const drawn = (state: ProjectState, file: FileRef | undefined): Drawn => {
    const { item, path } = named(state, file);
    const root = ownRoot(state);
    const log = state.kept.log;
    const reached = behind(log, headOf(state, root));
    /* a level has the commits of everything in it */
    const within = new Set(subtree(state, item).map(one => one.id));
    const touching = log
      .filter(commit => reached.has(commit.hash) && commit.touched.some(touched => within.has(touched.itemId)))
      .reverse();
    /* a file that is written from the document of its item, as the page.html of a web page, is what the document
       said when the project started and what it says now; the file a document is kept in is the document; and any
       other file is as it started */
    const started = startText(world, state, item);
    const kept = state.documents.get(item.id)?.text;
    const written = writtenFile(world, item, path, started);
    const own = written === undefined && path === (filesOf(world, state, item)[0] ?? '');
    const beside = own || written !== undefined ? undefined : startFile(world, state, item, path);
    const start = written ?? (own ? textNow(world, item, started) : (beside?.text ?? ''));
    const text =
      written !== undefined
        ? (writtenFile(world, item, path, kept ?? started) ?? start)
        : own
          ? textNow(world, item, kept ?? start)
          : start;
    const change = root.changes.find(group => group.itemId === item.id)?.files.find(one => one.path === path)?.state;
    const fresh = !touching.length && (change === ChangeState.ADDED || change === ChangeState.UNVERSIONED);
    const changed = change !== undefined && change !== ChangeState.UNSPECIFIED;
    const first = touching[0]?.touched.find(touched => touched.itemId === item.id)?.state;
    return {
      item,
      path,
      touching,
      known: !fresh && first !== ChangeState.ADDED,
      /* a text that was changed here since the last commit is what the commits made up to where it was changed */
      made: lines(changed && text !== start ? start : text),
      now: lines(text),
      notText: beside?.notText ?? '',
      pending: changed && !fresh && text === start,
      fresh,
    };
  };
  /* How many of its lines a file has after so many of the commits that touched it. What wrote it are those commits,
     what was there before them and a change that is not committed, and each wrote as many lines as the others; where
     the file has fewer lines than that, the last of them wrote a line each. */
  const linesAfter = (file: Drawn, commits: number): number => {
    const count = file.made.length;
    const parts = (file.known ? 1 : 0) + file.touching.length + (file.pending ? 1 : 0);
    const done = (file.known ? 1 : 0) + commits;
    return count >= parts ? Math.floor((count * done) / (parts || 1)) : Math.max(0, count - (parts - done));
  };
  /* the text of a file after so many of its commits, or nothing where there was no file yet */
  const textAfter = (file: Drawn, commits: number): string | null =>
    file.fresh || (!commits && !file.known) ? null : whole(file.made.slice(0, linesAfter(file, commits)));
  /* how many of the commits that touched a file a commit has behind it, itself among them */
  const commitsAt = (state: ProjectState, file: Drawn, asked: string): number => {
    /* a commit by its hash or the start of it, or by a branch or a tag that is at it */
    const at = commitAt(state, ownRoot(state), asked.trim());
    if (!at) throw new Refused('unknown', `There is no commit ${asked.trim()} here.`);
    const reached = behind(state.kept.log, at);
    return file.touching.filter(commit => reached.has(commit.hash)).length;
  };

  world.on(Git.method.diff, (state, request) => {
    const file = drawn(state, request.file);
    const before = textAfter(file, request.from.trim() ? commitsAt(state, file, request.from) : file.touching.length);
    const after = request.to.trim() ? textAfter(file, commitsAt(state, file, request.to)) : whole(file.now);
    return {
      before: file.notText ? '' : (before ?? ''),
      after: file.notText ? '' : (after ?? ''),
      beforeMissing: before === null,
      afterMissing: after === null,
      notText: file.notText,
    };
  });

  /* the commits that touched the item of a file, the newest first, each with the one before it as its parent, as git
     says the parents of a history that is kept to a path; the oldest keeps its own where the file was there before */
  world.on(Git.method.fileHistory, (state, request) => {
    const file = drawn(state, request.file);
    const commits = file.touching
      .map((commit, at) => {
        const sent = clone(GitCommitSchema, commit);
        if (at || !file.known) sent.parents = at ? [file.touching[at - 1].hash] : [];
        sent.lane = 0;
        sent.parentLanes = [];
        return sent;
      })
      .reverse();
    const from = Number(request.after) || 0;
    const to = from + (request.limit || PART);
    return { commits: commits.slice(from, to), next: to < commits.length ? String(to) : '' };
  });

  /* each line of a file as it is committed, with the commit whose share it is in; the lines that were there before the
     commits that touched it are of the oldest commit there is */
  world.on(Git.method.annotate, (state, request) => {
    const file = drawn(state, request.file);
    const committed = textAfter(file, file.touching.length);
    if (committed === null || file.notText)
      throw new Refused(BY_GIT, `fatal: no such path '${fromRoot(state, file.item.id, file.path)}' in HEAD`);
    const oldest = state.kept.log.at(-1);
    return {
      lines: lines(committed).map((_line, at) => {
        const by = file.touching.find((_commit, nth) => at < linesAfter(file, nth + 1));
        const commit = at < linesAfter(file, 0) ? oldest : (by ?? oldest);
        return {
          hash: commit?.hash ?? '',
          author: commit?.author ?? '',
          at: commit?.at ?? '',
          message: (commit?.message ?? '').split('\n')[0],
        };
      }),
    };
  });
}
