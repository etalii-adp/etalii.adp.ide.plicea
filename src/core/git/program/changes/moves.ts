/* Files that were renamed or moved without git being told (FR-029): git says of such a file that it is gone, and of
   the file under its new name that git does not track it, or that it was added, where a JetBrains IDE shows one file
   that was renamed or moved. A file that is gone and one that is new are that file when the new one holds the same
   bytes, or most of what the last commit had of the gone one (MOVED_ENOUGH), measured as git finds a rename in a
   commit. Each pair is one change
   from then on, the new name with the old one beside it, and committing it commits the move. Nothing is written: git
   is asked only what the last commit has of a file, and the files are read where they are. */
import { inFolder, lstatIfThere, readBytes } from '../../../files';
import { ChangeState } from '../../../storage/gen/adp/storage/v1/git_pb';
import { linesOf, similarity, type Lines } from '../../diff/similar';
import type { Changed } from '../../../platform/git-state';
import { git } from '../answers';
import { inRepository, type Within } from '../within';
import { ignored } from '../../../log';

/* how large a file is looked at at most; how many files that are gone, and that are new, are paired at most, as each
   gone one is asked of git once for every commit it is gone from; and how far into a file what is no text is looked
   for, as git does */
const MOST_BYTES = 1024 * 1024;
export const MOST_GONE = 100;
export const MOST_NEW = 300;
const LOOKED_AT = 8000;
/* How much of a gone file a new one that is not the same must hold to be that file. Git asks half where a commit has
   both, but a change that is not committed yet is no move until shown so: the small settings files of two items of one
   kind share half their lines by their kind alone, and a new item beside one that was deleted is no rename of it. An
   item that was renamed keeps all but its name line. */
export const MOVED_ENOUGH = 0.7;

/* one file of a pair: the change git says, its bytes, and its lines where it is text */
interface Side {
  change: Changed;
  bytes: Buffer;
  lines?: Lines;
}
/* two files that may be one, and how much the one holds of the other */
interface Pair {
  gone: Side;
  come: Side;
  score: number;
  sameName: boolean;
}

/* what a commit has of a file, kept by the repository, the commit and the path: what a commit has never changes */
const MOST_KEPT = 512;
const committed = new Map<string, Promise<Buffer | undefined>>();
function committedOf(repository: string, head: string, path: string): Promise<Buffer | undefined> {
  const key = `${repository}\0${head}\0${path}`;
  let found = committed.get(key);
  if (!found) {
    found = git()
      .fileAt(repository, head, path)
      .then(bytes => bytes ?? undefined)
      .catch(ignored('git/moves'));
    committed.set(key, found);
    if (committed.size > MOST_KEPT) {
      committed.delete(committed.keys().next().value as string);
    }
  }
  return found;
}

/* the side of a file, where it is one that can be paired: not empty, not too large */
function sideOf(change: Changed, bytes: Buffer | undefined): Side | null {
  if (!bytes?.length || bytes.length > MOST_BYTES) {
    return null;
  }
  const text = !bytes.subarray(0, LOOKED_AT).includes(0);
  return { change, bytes, ...(text ? { lines: linesOf(bytes.toString('utf8')) } : {}) };
}
async function onDisk(repository: string, path: string): Promise<Buffer | undefined> {
  const file = inFolder(repository, ...path.split('/'));
  const about = await lstatIfThere(file);
  if (!about?.isFile() || !about.size || about.size > MOST_BYTES) {
    return undefined;
  }
  return readBytes(file).catch(ignored('git/moves'));
}
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/* the pairs that are one file each, the most alike first: the same bytes, then the same name, then the path */
function pairsOf(gone: readonly Side[], come: readonly Side[]): Pair[] {
  const pairs: Pair[] = [];
  for (const one of gone) {
    for (const other of come) {
      const score = one.bytes.equals(other.bytes)
        ? 1
        : one.lines && other.lines
          ? similarity(one.lines, other.lines)
          : 0;
      if (score >= MOVED_ENOUGH) {
        pairs.push({ gone: one, come: other, score, sameName: nameOf(one.change.path) === nameOf(other.change.path) });
      }
    }
  }
  return pairs.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.sameName) - Number(a.sameName) ||
      a.come.change.path.localeCompare(b.come.change.path) ||
      a.gone.change.path.localeCompare(b.gone.change.path),
  );
}

/* The changes of a project's root folder with every file that was renamed or moved as one change. `changed` is by
   paths from the root folder, which is `root` from the repository's; `head` is the commit that is checked out. */
export async function withMoves(
  repository: string,
  root: Within,
  head: string,
  changed: readonly Changed[],
): Promise<Changed[]> {
  const gone = changed.filter(change => change.state === ChangeState.DELETED);
  const come = changed.filter(change => change.state === ChangeState.UNVERSIONED || change.state === ChangeState.ADDED);
  if (!head || !gone.length || !come.length || gone.length > MOST_GONE || come.length > MOST_NEW) {
    return [...changed];
  }
  const named = inRepository(root);
  const [goneSides, comeSides] = await Promise.all([
    Promise.all(gone.map(async change => sideOf(change, await committedOf(repository, head, named(change.path))))),
    Promise.all(come.map(async change => sideOf(change, await onDisk(repository, named(change.path))))),
  ]);
  const pairs = pairsOf(
    goneSides.filter(side => !!side),
    comeSides.filter(side => !!side),
  );
  const paired = new Map<Changed, Changed>();
  const taken = new Set<Changed>();
  for (const { gone: one, come: other } of pairs) {
    if (taken.has(one.change) || paired.has(other.change)) {
      continue;
    }
    taken.add(one.change);
    paired.set(other.change, { path: other.change.path, state: ChangeState.RENAMED, previous: one.change.path });
  }
  return changed.flatMap(change => (taken.has(change) ? [] : [paired.get(change) ?? change]));
}
