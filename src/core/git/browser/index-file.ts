/* The index of a repository as git writes it, with the stages of a file in conflict, which isomorphic-git has no call
   for (etalii.adp spec 109, contracts/git-questions.md). */
import { sha1 } from '@noble/hashes/legacy.js';
import { encoder, decoder, type RunnerFs, type Bytes } from './file-system';
import { ignored } from '../../log';

export interface Entry {
  path: string;
  mode: number;
  oid: string;
  stage: number;
  size: number;
  mtime: number;
  /** whether the file is not laid out in the folder, and no change where it is not there */
  skip: boolean;
}
/* The mark of an entry whose file is not laid out (git's skip-worktree), in the flags of version 3. */
const EXTENDED = 0x4000;
const SKIP = 0x4000;
/* The index as git and isomorphic-git write it (versions 2 and 3): every entry with its stage, which isomorphic-git has
   no call for. */
export async function indexOf(fs: RunnerFs, gitdir: string): Promise<Entry[]> {
  let bytes: Bytes;
  try {
    bytes = (await fs.promises.readFile(`${gitdir}/index`)) as Bytes;
  } catch {
    return [];
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4);
  const count = view.getUint32(8);
  const entries: Entry[] = [];
  let at = 12;
  for (let n = 0; n < count; n++) {
    const mtime = view.getUint32(at + 8);
    const entryMode = view.getUint32(at + 24);
    const size = view.getUint32(at + 36);
    const oid = [...bytes.subarray(at + 40, at + 60)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    const flags = view.getUint16(at + 60);
    let name = at + 62;
    let skip = false;
    if (version >= 3 && flags & EXTENDED) {
      skip = !!(view.getUint16(name) & SKIP);
      name += 2;
    }
    let end = name;
    while (bytes[end] !== 0) {
      end++;
    }
    const path = decoder.decode(bytes.subarray(name, end));
    entries.push({ path, mode: entryMode, oid, stage: (flags >> 12) & 3, size, mtime, skip });
    at += (end - at + 8) & ~7;
  }
  return entries;
}

/* An entry of the index as its bytes are, so that the ones nobody changes are written as they were read. */
interface RawEntry {
  path: string;
  stage: number;
  raw: Bytes;
}
/* the entries of the index as they are written, and the version of its form; none where there is no index */
async function rawEntries(fs: RunnerFs, gitdir: string): Promise<RawEntry[]> {
  const read = await fs.promises.readFile(`${gitdir}/index`).catch(ignored('git/browser/index-file'));
  if (!read) {
    return [];
  }
  const bytes = read as Bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4);
  const count = view.getUint32(8);
  const entries: RawEntry[] = [];
  let at = 12;
  for (let n = 0; n < count; n++) {
    const flags = view.getUint16(at + 60);
    let name = at + 62;
    if (version >= 3 && flags & EXTENDED) {
      name += 2;
    }
    let end = name;
    while (bytes[end] !== 0) {
      end++;
    }
    const length = (end - at + 8) & ~7;
    entries.push({
      path: decoder.decode(bytes.subarray(name, end)),
      stage: (flags >> 12) & 3,
      raw: bytes.slice(at, at + length),
    });
    at += length;
  }
  return entries;
}
/* an entry made here; `stats` is the file as it lies there, where its content is the entry's, so that git need not
   read it to know that it did not change; `skip` says that the file is not laid out */
function rawEntry(
  path: string,
  mode: number,
  oid: string,
  stage: number,
  { stats, skip }: { stats?: FileTimes | undefined; skip?: boolean | undefined } = {},
): RawEntry {
  const named = encoder.encode(path);
  const name = skip ? 64 : 62;
  const raw = new Uint8Array((name + named.length + 8) & ~7);
  const entry = new DataView(raw.buffer);
  if (stats) {
    for (const [at, ms] of [
      [0, stats.ctimeMs],
      [8, stats.mtimeMs],
    ] as const) {
      const seconds = Math.floor(ms / 1000);
      entry.setUint32(at, seconds);
      entry.setUint32(at + 4, Math.floor((ms - seconds * 1000) * 1_000_000));
    }
    entry.setUint32(16, stats.dev);
    entry.setUint32(20, stats.ino);
    entry.setUint32(28, stats.uid);
    entry.setUint32(32, stats.gid);
    entry.setUint32(36, stats.size);
  }
  entry.setUint32(24, mode);
  for (let n = 0; n < 20; n++) {
    raw[40 + n] = Number.parseInt(oid.slice(2 * n, 2 * n + 2), 16);
  }
  entry.setUint16(60, (skip ? EXTENDED : 0) | (stage << 12) | Math.min(named.length, 0xfff));
  if (skip) {
    entry.setUint16(62, SKIP);
  }
  raw.set(named, name);
  return { path, stage, raw };
}
/* the index written from its entries, in git's order, with the checksum git reads it by: of version 3 where an entry
   has the flags that version 2 has no room for, as git writes it */
async function writeEntries(fs: RunnerFs, gitdir: string, entries: RawEntry[]): Promise<void> {
  entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.stage - b.stage));
  const size = 12 + entries.reduce((sum, entry) => sum + entry.raw.length, 0);
  const out = new Uint8Array(size + 20);
  const header = new DataView(out.buffer);
  out.set(encoder.encode('DIRC'), 0);
  header.setUint32(4, entries.some(({ raw }) => (raw[60] ?? 0) & (EXTENDED >> 8)) ? 3 : 2);
  header.setUint32(8, entries.length);
  let to = 12;
  for (const entry of entries) {
    out.set(entry.raw, to);
    to += entry.raw.length;
  }
  out.set(sha1(out.subarray(0, size)), size);
  await fs.promises.writeFile(`${gitdir}/index`, out);
}

/* A file in conflict in the index, as `apply --3way` leaves it: its entry is replaced by one for each side that has
   it (1 the base, 2 ours, 3 theirs). isomorphic-git has no call for that, so the index is written here: every other
   entry as it was. */
export async function writeConflict(
  fs: RunnerFs,
  gitdir: string,
  path: string,
  mode: number,
  sides: Array<[1 | 2 | 3, string]>,
): Promise<void> {
  const entries = await rawEntries(fs, gitdir);
  const kept = entries.filter(entry => entry.path !== path);
  await writeEntries(fs, gitdir, [...kept, ...sides.map(([stage, oid]) => rawEntry(path, mode, oid, stage))]);
}

/** What the index keeps of a file as it lies in the folder. */
export interface FileTimes {
  ctimeMs: number;
  mtimeMs: number;
  dev: number;
  ino: number;
  uid: number;
  gid: number;
  size: number;
}
/** An entry an index gets: with the file as it lies there where its content is the entry's, or as one that is not laid
    out. */
export interface IndexChange {
  mode: number;
  oid: string;
  stats?: FileTimes | undefined;
  skip?: boolean | undefined;
}
/* Many entries of the index changed in one write, where isomorphic-git writes the whole index again for each: a path
   gets the entry it is given, or none, and every other entry stays as it was. */
export async function changeIndex(
  fs: RunnerFs,
  gitdir: string,
  changes: ReadonlyMap<string, IndexChange | undefined>,
): Promise<void> {
  const entries = await rawEntries(fs, gitdir);
  const next = entries.filter(entry => !changes.has(entry.path));
  for (const [path, entry] of changes) {
    if (entry) {
      next.push(rawEntry(path, entry.mode, entry.oid, 0, entry));
    }
  }
  await writeEntries(fs, gitdir, next);
}

/* The index of files that are all as they were committed, written whole: every entry with its mode, its size and
   the id of its content, and no time or number of the file system, so the same files give the same bytes wherever
   it is written. git and the browser's git compare a file's content where its times say nothing. */
export async function writeIndex(
  fs: RunnerFs,
  gitdir: string,
  files: Array<{ path: string; mode: number; oid: string; size: number }>,
): Promise<void> {
  const ordered = files
    .map(file => ({ ...file, named: encoder.encode(file.path) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const size = 12 + ordered.reduce((sum, file) => sum + ((62 + file.named.length + 8) & ~7), 0);
  const out = new Uint8Array(size + 20);
  const view = new DataView(out.buffer);
  out.set(encoder.encode('DIRC'), 0);
  view.setUint32(4, 2);
  view.setUint32(8, ordered.length);
  let at = 12;
  for (const file of ordered) {
    view.setUint32(at + 24, file.mode);
    view.setUint32(at + 36, file.size);
    for (let n = 0; n < 20; n++) {
      out[at + 40 + n] = Number.parseInt(file.oid.slice(2 * n, 2 * n + 2), 16);
    }
    view.setUint16(at + 60, Math.min(file.named.length, 0xfff));
    out.set(file.named, at + 62);
    at += (62 + file.named.length + 8) & ~7;
  }
  out.set(sha1(out.subarray(0, size)), size);
  await fs.promises.writeFile(`${gitdir}/index`, out);
}
