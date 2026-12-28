/* The commits of several repositories as one log, and the details of one commit. */
import { type LogAsk, type LogOfRoots, type Reader, type RootAsk, partOfRoots } from '../log';
import { git } from '../answers';
import { type CommitRead, type FileRead, filesBetween } from '../update';
import { type Within, inProject, rootIn } from '../within';
import { nth, present } from '../../../platform/present';
import { changing } from '../run';
import { ResetMode } from '../../../storage/gen/adp/storage/v1/git_pb';

/* A part of the log of several repositories, each read from its own folder. A root that has nothing for this log, as
   one git cannot be asked of or one a file the log is kept to is not of, is asked as none: it keeps its place among
   the roots, and has no commit. */
export function logOfRoots(
  roots: ReadonlyArray<RootAsk | null>,
  ask: Pick<LogAsk, 'author' | 'text' | 'since' | 'after' | 'limit'>,
): Promise<LogOfRoots | null> {
  return partOfRoots(
    roots.map(
      (root): Reader =>
        async (count, skip) =>
          root
            ? root.from
              ? git().log(root.repository, count, skip, root.from, root.within)
              : git().logAll(root.repository, count, skip, root.within)
            : [],
    ),
    ask,
  );
}

/* a commit with the files of a folder of the repository it changed, each by its path from that folder */
export interface CommitDetailsRead {
  commit: CommitRead;
  files: FileRead[];
  /* the branches that have it behind them, local ones and those of the remotes */
  branches: string[];
}
/* The commits that were read by their whole hash, with their files: every window that shows a commit asks for it
   again whenever git says something new, and git was started twice for each (record of spec 101, section 6). The
   branches that have a commit behind them are asked every time. */
const COMMITS_KEPT = 200;
const commitsRead = new Map<string, Pick<CommitDetailsRead, 'commit' | 'files'>>();
async function commitWithFiles(
  repository: string,
  hash: string,
  root: Within,
): Promise<Pick<CommitDetailsRead, 'commit' | 'files'> | null> {
  const shown = await git().show(repository, hash, rootIn(root));
  const { commit } = shown;
  if (!commit) {
    return null;
  }
  const named = inProject(root);
  const files = commit.parents.length
    ? await filesBetween(repository, nth(commit.parents, 0), commit.hash, root)
    : /* git was asked for the files of the root alone */
      shown.files.flatMap((file): FileRead[] => {
        const path = named(file.path);
        return path === undefined ? [] : [{ path, state: file.state }];
      });
  return { commit, files };
}
/* The files of a commit are what it changed beside its first parent, which for a merge is what the merge brought in;
   the first commit of a repository added every file it has. */
export async function readCommit(repository: string, asked: string, root: Within): Promise<CommitDetailsRead | null> {
  const key = JSON.stringify([repository, root, asked]);
  const read = commitsRead.get(key) ?? (await commitWithFiles(repository, asked, root));
  if (!read) {
    return null;
  }
  const { commit, files } = read;
  /* a commit that is named by its whole hash is the same commit with the same files whenever it is asked for */
  if (asked === commit.hash && !commitsRead.has(key)) {
    if (commitsRead.size >= COMMITS_KEPT) {
      commitsRead.delete(present(commitsRead.keys().next().value, 'commitsRead.keys().next().value'));
    }
    commitsRead.set(key, read);
  }
  const branches = await git().containing(repository, commit.hash);
  return { commit, files, branches };
}

/* applies the change of a commit on top of what is checked out, as a commit of its own */
export function cherryPick(repository: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    await git().cherryPick(repository, hash);
  });
}
/* takes the change of a commit back, as a commit of its own */
export function revert(repository: string, hash: string): Promise<void> {
  return changing(repository, async () => {
    await git().revert(repository, hash);
  });
}

const MODES: Partial<Record<ResetMode, 'soft' | 'mixed' | 'hard'>> = {
  [ResetMode.SOFT]: 'soft',
  [ResetMode.MIXED]: 'mixed',
  [ResetMode.HARD]: 'hard',
};
export const modeOf = (mode: ResetMode): 'soft' | 'mixed' | 'hard' | undefined => MODES[mode];
/* Has the branch that is checked out be at a commit. Soft leaves the files and what git was told to commit, mixed
   leaves the files, and hard leaves neither: every change that is not committed is gone. */
export function reset(repository: string, hash: string, mode: 'soft' | 'mixed' | 'hard'): Promise<void> {
  return changing(repository, async () => {
    await git().reset(repository, mode, hash);
  });
}
