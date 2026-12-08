/* The index of a repository as git writes it, with the stages of a file in conflict, which isomorphic-git has no call
   for (etalii.adp spec 109, contracts/git-questions.md). */
import { sha1 } from '@noble/hashes/legacy.js';
import { encoder, decoder, type RunnerFs, type Bytes } from './file-system';

export interface Entry {
  path: string;
  mode: number;
  oid: string;
  stage: number;
  size: number;
  mtime: number;
}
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
    if (version >= 3 && flags & 0x4000) name += 2;
    let end = name;
    while (bytes[end] !== 0) end++;
    const path = decoder.decode(bytes.subarray(name, end));
    entries.push({ path, mode: entryMode, oid, stage: (flags >> 12) & 3, size, mtime });
    at += (end - at + 8) & ~7;
  }
  return entries;
}

/* A file in conflict in the index, as `apply --3way` leaves it: its entry is replaced by one for each side that has
   it (1 the base, 2 ours, 3 theirs). isomorphic-git has no call for that, so the index is written here: every other
   entry as it was, in git's order, and the checksum git reads it by. */
export async function writeConflict(
  fs: RunnerFs,
  gitdir: string,
  path: string,
  mode: number,
  sides: Array<[1 | 2 | 3, string]>,
): Promise<void> {
  const bytes = (await fs.promises.readFile(`${gitdir}/index`)) as Bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4);
  const count = view.getUint32(8);
  const kept: Array<{ path: string; stage: number; raw: Bytes }> = [];
  let at = 12;
  for (let n = 0; n < count; n++) {
    const flags = view.getUint16(at + 60);
    let name = at + 62;
    if (version >= 3 && flags & 0x4000) name += 2;
    let end = name;
    while (bytes[end] !== 0) end++;
    const length = (end - at + 8) & ~7;
    const entryPath = decoder.decode(bytes.subarray(name, end));
    if (entryPath !== path) kept.push({ path: entryPath, stage: (flags >> 12) & 3, raw: bytes.slice(at, at + length) });
    at += length;
  }
  const named = encoder.encode(path);
  for (const [stage, oid] of sides) {
    const length = (62 + named.length + 8) & ~7;
    const raw = new Uint8Array(length);
    const entry = new DataView(raw.buffer);
    entry.setUint32(24, mode);
    for (let n = 0; n < 20; n++) raw[40 + n] = parseInt(oid.slice(2 * n, 2 * n + 2), 16);
    entry.setUint16(60, (stage << 12) | Math.min(named.length, 0xfff));
    raw.set(named, 62);
    kept.push({ path, stage, raw });
  }
  kept.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.stage - b.stage));
  const size = 12 + kept.reduce((sum, entry) => sum + entry.raw.length, 0);
  const out = new Uint8Array(size + 20);
  const header = new DataView(out.buffer);
  out.set(encoder.encode('DIRC'), 0);
  header.setUint32(4, version);
  header.setUint32(8, kept.length);
  let to = 12;
  for (const entry of kept) {
    out.set(entry.raw, to);
    to += entry.raw.length;
  }
  out.set(sha1(out.subarray(0, size)), size);
  await fs.promises.writeFile(`${gitdir}/index`, out);
}
