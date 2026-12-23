/* Commit and Rollback on the real repository (FR-029, FR-035, FR-036). Both take the files that are named and no other:
   each is a file of the project's root folder, named by its path from there, and what is staged or changed beside
   them, in the project or outside it, is left as it is. A commit runs the hooks git runs for one, as in a terminal;
   where a hook or git itself refuses, its own words are what is thrown. */
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { writeTo } from '../../files';
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';
import { changing } from './run';
import type { Changed } from './status';
import { git } from './answers';

let written = 0;

/* The files git is to be told of before what is named is committed, rolled back or shelved: each it does not track,
   and the new name of each that was renamed or moved, which git may not track yet (moves.ts). Telling git of a file
   it tracks already changes nothing that is then committed, taken back or set aside. */
export const untracked = (files: readonly Changed[]): string[] =>
  files
    .filter(file => file.state === ChangeState.UNVERSIONED || file.state === ChangeState.RENAMED)
    .map(file => file.path);

/* a path of the project's root folder as the repository names it */
const inRepository =
  (root: string) =>
  (path: string): string =>
    root ? `${root}/${path}` : path;

/* Commits the changes that are named. A file git does not track is added first, which is how ticking one takes it
   with the commit; a file that has another name takes the name it had with it, so that the commit holds the move. The
   message goes to git in a file of the program's own, which is `scratch`, and never as an argument. An amended
   commit may name no file: the last commit then gets another message and nothing else. The administration portal
   says who its commits are by (spec 101, FR-048); every other commit is by who git says the person is. */
export async function commit(
  repository: string,
  root: string,
  files: readonly Changed[],
  message: string,
  amend: boolean,
  scratch: string,
  /* who the commit is by, where the program says so; git's own answer, as in a terminal, where it does not */
  by?: { name: string; email: string },
): Promise<void> {
  const named = inRepository(root);
  const unversioned = untracked(files).map(named);
  const paths = files.flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])]).map(named);
  await mkdir(scratch, { recursive: true, mode: 0o700 });
  const file = join(scratch, `commit-${process.pid}-${++written}.txt`);
  await writeTo(file, message + '\n', { mode: 0o600 });
  try {
    await changing(repository, async () => {
      if (unversioned.length) {
        await git().add(repository, unversioned);
      }
      if (by) {
        await git().commitAs(repository, file, by.name, by.email, paths, amend);
      } else {
        await git().commit(repository, file, amend, paths);
      }
    });
  } finally {
    await rm(file, { force: true });
  }
}

/* "Add to VCS": the files that are named, which git does not track, are added to it. Each is a change from then on:
   it is committed with the others, and a rollback makes it a file git does not track again. */
export async function add(repository: string, root: string, files: readonly Changed[]): Promise<void> {
  const named = inRepository(root);
  await changing(repository, async () => {
    await git().add(
      repository,
      files.map(file => named(file.path)),
    );
  });
}

/* Takes the changes of the files that are named back: each is as the last commit has it. A file that was added and
   never committed is one git does not track again, and stays as a file, as in a JetBrains IDE; where deleteAdded is
   asked for, which is that IDE's "Delete local copies of added files", it is deleted. One that got another name has
   the name it had. A file git does not track has nothing to take back: it is named only with deleteAdded, which is
   the Commit part's "Delete" of a new file, and is then deleted as well. */
export async function rollback(
  repository: string,
  root: string,
  files: readonly Changed[],
  deleteAdded = false,
): Promise<void> {
  const named = inRepository(root);
  const added = files.filter(file => file.state === ChangeState.ADDED).map(file => named(file.path));
  const others = files
    .filter(file => file.state !== ChangeState.ADDED && file.state !== ChangeState.UNVERSIONED)
    .flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])])
    .map(named);
  const moved = files.filter(file => file.state === ChangeState.RENAMED).map(file => named(file.path));
  const loose = deleteAdded
    ? files.filter(file => file.state === ChangeState.UNVERSIONED).map(file => named(file.path))
    : [];
  await changing(repository, async () => {
    /* a file that was moved goes back to where it was: git is told of its new name first, so that it is taken away */
    if (moved.length) {
      await git().add(repository, moved);
    }
    if (others.length) {
      await git().restore(repository, others);
    }
    if (added.length) {
      await git().forget(repository, added);
    }
    if (added.length && deleteAdded) {
      await git().clean(repository, added);
    }
    if (loose.length) {
      await git().clean(repository, loose);
    }
  });
}
