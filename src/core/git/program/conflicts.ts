/* Conflicts on the real repository (FR-035): the sides of a file git could not merge, the file resolved by a text or
   by one of its sides, and what the repository is in the middle of continued or aborted. Every path is from the
   repository's folder and is one git itself names as in conflict; git is asked by the rows of the table alone. */
import { perhaps } from '../../platform/present';
import { lstat, mkdir, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { writeTo } from '../../files';
import { Refused } from '../../storage/backend';
import { Operation } from '../../storage/gen/adp/storage/v1/git_pb';
import { NONE, onDisk, placed, sideOf, type Side } from './file';
import { changing } from './run';
import { git } from './answers';

/* a side as git names it: what both started from, what is checked out, and what is brought in */
type Stage = 'base' | 'ours' | 'theirs';
async function staged(repository: string, stage: Stage, file: string): Promise<Side> {
  const bytes = await git().conflictSide(repository, stage, file);
  return bytes ? sideOf(bytes) : NONE;
}

/* Which of git's sides is the person's. In a rebase git checks out what the branch is rebased onto and brings the
   person's own commits in one by one, so what it calls theirs is yours to the person, as a JetBrains IDE shows it. */
export const sidesIn = (operation: Operation): { yours: 'ours' | 'theirs'; theirs: 'ours' | 'theirs' } =>
  operation === Operation.REBASE ? { yours: 'theirs', theirs: 'ours' } : { yours: 'ours', theirs: 'theirs' };

export interface ConflictRead {
  yours: Side;
  base: Side;
  theirs: Side;
  /* the file as it is on disk, with git's markers where git wrote them */
  result: Side;
}
/* The three sides of a file in conflict, and what the merge wrote of it, as the conflict is to be settled. */
export async function conflictOf(repository: string, file: string, operation: Operation): Promise<ConflictRead> {
  const which = sidesIn(operation);
  const [yours, base, theirs, result] = await Promise.all([
    staged(repository, which.yours, file),
    staged(repository, 'base', file),
    staged(repository, which.theirs, file),
    onDisk(repository, file),
  ]);
  return { yours, base, theirs, result };
}

/* A file in conflict is the text that is given, and git has it as resolved. Where a link or a folder is in its place
   nothing is written. */
export async function resolve(repository: string, file: string, text: string): Promise<void> {
  const at = await placed(repository, file);
  const found = await lstat(at).catch(() => null);
  if (found && !found.isFile()) {
    throw new Refused('invalid', 'That is no file.');
  }
  await changing(repository, async () => {
    await mkdir(dirname(at), { recursive: true });
    await writeTo(at, text);
    await git().add(repository, [file]);
  });
}

/* Files in conflict are each as one side has them, and git has them as resolved. A file that side does not have is
   deleted, which is what that side did to it. */
export async function accept(repository: string, files: readonly string[], side: 'ours' | 'theirs'): Promise<void> {
  await changing(repository, async () => {
    for (const file of files) {
      if ((await staged(repository, side, file)).missing) {
        await rm(await placed(repository, file), { force: true });
      } else {
        await git().resolveWith(repository, side, file);
      }
      await git().add(repository, [file]);
    }
  });
}

const GOING = {
  [Operation.MERGE]: 'mergeGoing',
  [Operation.REBASE]: 'rebaseGoing',
  [Operation.CHERRY_PICK]: 'cherryPickGoing',
  [Operation.REVERT]: 'revertGoing',
} as const;
/* what a repository is in the middle of goes on, or is given up with everything as it was before it */
export async function going(repository: string, operation: Operation, how: 'continue' | 'abort'): Promise<void> {
  const row = perhaps(GOING[operation as keyof typeof GOING]);
  if (!row) {
    throw new Refused('invalid', 'The repository is in the middle of nothing.');
  }
  await changing(repository, () => git()[row](repository, how));
}
