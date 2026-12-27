/* The shelf (FR-030; contracts/git-concepts.md, "The Shelf"): changes that are set aside under a name and taken out of
   the files, as a JetBrains IDE has it. It is the IDE's own and nothing of git's: a person's, of one project, kept in
   the data folder of the system as a patch per file, and in no repository. A shelved change that was unshelved or
   deleted is listed as deleted until it is restored or deleted for good. */
import { perhaps } from '../../platform/present';
import { log } from '../../log';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { inFolder, writeTo } from '../../files';
import { parse, stringify } from 'yaml';
import { Refused } from '../../storage/backend';
import { ChangeState } from '../../storage/gen/adp/storage/v1/git_pb';
import { gitHost } from '../port';
import { changing, GitRefused } from './run';
import type { Changed } from './status';
import { git } from './answers';
import { untracked } from './commit';
import { inRepository, type Within } from './within';

export interface ShelvedFile {
  /* from the project's root folder */
  path: string;
  /* where a file that got another name was */
  previous?: string;
  state: ChangeState;
  /* the file its patch is kept in, in the folder of the shelved change */
  patch: string;
}
export interface Shelved {
  id: string;
  name: string;
  /* when it was shelved, as RFC 3339 */
  at: string;
  deleted: boolean;
  /* the link whose folder the files are of, where they are of one and not of the project's own repository */
  root?: string;
  files: ShelvedFile[];
}
export interface Shelf {
  shelved: Shelved[];
}

const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
/* the name of a patch is one the program gave it: a number, and nothing that leads out of its folder */
const PATCH = /^\d+\.patch$/;

/* What a file holds, as a shelf that holds together whatever was written into the file by hand: each shelved change
   with an id of its own and a name, and each of its files with a path, a state and a patch of the program's naming. */
export function shelfOf(kept: string | null): Shelf {
  let read: Partial<Shelf> | null = null;
  try {
    read = kept ? (parse(kept) as Partial<Shelf> | null) : null;
  } catch (error) {
    /* a file nobody can read is as no file */
    log.debug('git/program/shelf', 'An error was let go', error);
  }
  const shelved: Shelved[] = [];
  for (const one of read && typeof read === 'object' && Array.isArray(read.shelved) ? read.shelved : []) {
    if (!perhaps(one) || !text(one.id) || !/^[a-z0-9]+$/i.test(one.id) || !text(one.name)) {
      continue;
    }
    if (shelved.some(other => other.id === one.id)) {
      continue;
    }
    const files: ShelvedFile[] = [];
    for (const file of Array.isArray(one.files) ? one.files : []) {
      if (perhaps(file) && text(file.path) && text(file.patch) && PATCH.test(file.patch) && ChangeState[file.state]) {
        files.push({
          path: file.path,
          ...(text(file.previous) ? { previous: file.previous } : {}),
          state: file.state,
          patch: file.patch,
        });
      }
    }
    shelved.push({
      id: one.id,
      name: one.name.trim(),
      at: text(one.at) ? one.at : '',
      deleted: one.deleted === true,
      ...(text(one.root) ? { root: one.root } : {}),
      files,
    });
  }
  return { shelved };
}

/* the shelved change of an id, or a refusal that says it is not there */
export function shelvedOf(shelf: Shelf, id: string): Shelved {
  const found = shelf.shelved.find(one => one.id === id);
  if (!found) {
    throw new Refused('unknown', 'That shelved change is not on the shelf any more.');
  }
  return found;
}

/* ---- kept ---------------------------------------------------------------------------------------------------------- */

/* The shelves of the accounts of one project, each read from its file when it is asked for first and written when it
   changed. `folder` says where an account keeps its shelf: a file `shelf.yaml` and a folder `shelf` with a folder of
   patches per shelved change. */
export class KeptShelf {
  private readonly read = new Map<string, Promise<Shelf>>();

  private readonly folder: (accountId: string) => string;

  constructor(folder: (accountId: string) => string) {
    this.folder = folder;
  }

  /* where the patches of a shelved change are */
  patches(accountId: string, id: string): string {
    return join(this.folder(accountId), 'shelf', id);
  }
  of(accountId: string): Promise<Shelf> {
    let shelf = this.read.get(accountId);
    if (!shelf) {
      this.read.set(
        accountId,
        (shelf = gitHost()
          .read(join(this.folder(accountId), 'shelf.yaml'))
          .then(shelfOf)),
      );
    }
    return shelf;
  }
  /* Changes an account's shelf and keeps it. Where the change is refused, it is as it was. */
  async change<T>(accountId: string, change: (shelf: Shelf) => T | Promise<T>): Promise<T> {
    const shelf = await this.of(accountId);
    const before = structuredClone(shelf);
    try {
      const done = await change(shelf);
      await gitHost().write(join(this.folder(accountId), 'shelf.yaml'), stringify(shelf));
      return done;
    } catch (error) {
      Object.assign(shelf, before);
      throw error;
    }
  }
  /* deletes the patches of a shelved change, or the ones that are named */
  async forget(accountId: string, id: string, patches?: readonly string[]): Promise<void> {
    const folder = this.patches(accountId, id);
    if (!patches) {
      await rm(folder, { recursive: true, force: true });
    } else {
      for (const patch of patches) {
        if (PATCH.test(patch)) {
          await rm(join(folder, patch), { force: true });
        }
      }
    }
  }
}

/* ---- on the repository --------------------------------------------------------------------------------------------- */

/* Sets the changes that are named aside: a patch of each is written into `folder`, which is the program's own, and
   the files are as the last commit has them. A file git does not track is added first, so that its patch holds it,
   and is no file any more afterwards; it comes back as an added one. What is staged or changed beside the named
   files stays as it is. */
export async function shelve(
  repository: string,
  root: Within,
  files: readonly Changed[],
  folder: string,
): Promise<ShelvedFile[]> {
  const named = inRepository(root);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  return changing(repository, async () => {
    const unversioned = untracked(files).map(named);
    if (unversioned.length) {
      await git().add(repository, unversioned);
    }
    const shelved: ShelvedFile[] = [];
    for (const file of files) {
      const paths = [file.path, ...(file.previous ? [file.previous] : [])].map(named);
      const bytes = await git().patch(repository, paths);
      if (!bytes.length) {
        continue;
      }
      const patch = `${shelved.length + 1}.patch`;
      await writeTo(inFolder(folder, patch), bytes, { mode: 0o600 });
      shelved.push({
        path: file.path,
        ...(file.previous ? { previous: file.previous } : {}),
        state: file.state === ChangeState.UNVERSIONED ? ChangeState.ADDED : file.state,
        patch,
      });
    }
    /* out of the files: what was there before is as the last commit has it, and what was added is no file */
    const added = shelved.filter(file => file.state === ChangeState.ADDED).map(file => named(file.path));
    const others = shelved
      .filter(file => file.state !== ChangeState.ADDED)
      .flatMap(file => [file.path, ...(file.previous ? [file.previous] : [])])
      .map(named);
    if (others.length) {
      await git().restore(repository, others);
    }
    if (added.length) {
      await git().forget(repository, added);
      await git().clean(repository, added);
    }
    return shelved;
  });
}

/* what bringing shelved files back came to */
export interface Unshelved {
  applied: ShelvedFile[];
  /* of the applied ones: the files that changed meanwhile where the patch changes them, which are in conflict now */
  conflicts: ShelvedFile[];
  /* the files git could not bring back at all, each with git's own words; they stay on the shelf */
  failed: Array<{ file: ShelvedFile; words: string }>;
}
/* Brings shelved files back: each patch is applied with what the file is now taken into account, so a file that
   changed meanwhile is merged, with a conflict where it must. A file whose patch does not apply at all stays as it
   is. */
export async function unshelve(repository: string, folder: string, files: readonly ShelvedFile[]): Promise<Unshelved> {
  const done: Unshelved = { applied: [], conflicts: [], failed: [] };
  await changing(repository, async () => {
    for (const file of files) {
      try {
        await git().apply(repository, join(folder, file.patch));
        done.applied.push(file);
      } catch (error) {
        if (!(error instanceof GitRefused) || error.missing) {
          throw error;
        }
        /* git says so where it applied a patch and left a conflict in the file */
        if (/with conflicts/i.test(error.words)) {
          done.applied.push(file);
          done.conflicts.push(file);
        } else {
          done.failed.push({ file, words: error.words });
        }
      }
    }
  });
  return done;
}
