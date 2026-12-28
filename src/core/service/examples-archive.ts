/* The example archive (etalii.adp spec 109, contracts/backends.md): a file system as one file, which the build writes
   as dist/pages/examples.bin and the worker writes into its own file system when it starts on the examples. It is the
   length of an index as 4 bytes, the index as JSON, `{ "files": [[path, length], …] }`, and then the bytes of every
   file in that order. A path that ends in / is a folder without files. A file with the bytes of one before it has that
   one's place in the list as a third value and no bytes of its own: the remote of the examples holds the objects the
   repository holds. The paths are in order, so the same file system gives the same bytes. */
import type { Bytes, RunnerFs } from '../git/browser/file-system';
import { sha1 } from '@noble/hashes/legacy.js';
import { textOrder } from '../platform/texts/order';

type Listed = [path: string, length: number] | [path: string, length: number, same: number];
const hex = (bytes: Bytes): string => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
const asBytes = (read: string | Bytes): Bytes => (typeof read === 'string' ? new TextEncoder().encode(read) : read);

/** The archive of the folders `roots` of a file system; where that file system has them under another folder (`at`),
    the archive names them without it. */
export async function pack(fs: RunnerFs, roots: string[], at = ''): Promise<Bytes> {
  const files: Listed[] = [];
  const kept: Bytes[] = [];
  const seen = new Map<string, number>();
  const walk = async (folder: string): Promise<void> => {
    const names = (await fs.promises.readdir(at + folder)).sort(textOrder);
    if (!names.length) {
      files.push([folder + '/', 0]);
    }
    for (const name of names) {
      const path = `${folder}/${name}`;
      if ((await fs.promises.stat(at + path)).isDirectory()) {
        await walk(path);
        continue;
      }
      const bytes = asBytes(await fs.promises.readFile(at + path));
      const key = hex(sha1(bytes));
      const same = seen.get(key);
      if (same === undefined) {
        seen.set(key, files.length);
        files.push([path, bytes.length]);
        kept.push(bytes);
      } else {
        files.push([path, bytes.length, same]);
      }
    }
  };
  for (const root of [...roots].sort(textOrder)) {
    await walk(root.replace(/(?<!\/)\/+$/, ''));
  }
  const index = new TextEncoder().encode(JSON.stringify({ files }));
  const out = new Uint8Array(4 + index.length + kept.reduce((sum, bytes) => sum + bytes.length, 0));
  new DataView(out.buffer).setUint32(0, index.length);
  out.set(index, 4);
  let end = 4 + index.length;
  for (const bytes of kept) {
    out.set(bytes, end);
    end += bytes.length;
  }
  return out;
}

/** Writes what an archive holds into a file system; answers how many files it wrote. */
export async function unpack(archive: Bytes, fs: RunnerFs): Promise<number> {
  const wrong = (): Error => new Error('The example archive cannot be read.');
  if (archive.length < 4) {
    throw wrong();
  }
  const length = new DataView(archive.buffer, archive.byteOffset, archive.byteLength).getUint32(0);
  if (4 + length > archive.length) {
    throw wrong();
  }
  let files: Listed[];
  try {
    files = (JSON.parse(new TextDecoder().decode(archive.subarray(4, 4 + length))) as { files: Listed[] }).files;
  } catch {
    throw wrong();
  }
  const made = new Set<string>();
  const folder = async (path: string): Promise<void> => {
    if (made.has(path)) {
      return;
    }
    await fs.promises.mkdir(path, { recursive: true });
    made.add(path);
  };
  const where: Array<[from: number, to: number]> = [];
  let at = 4 + length;
  let written = 0;
  for (const [path, size, same] of files) {
    if (path.endsWith('/')) {
      await folder(path.slice(0, -1));
      where.push([at, at]);
      continue;
    }
    const [from, to] = same === undefined ? [at, at + size] : (where[same] ?? [0, -1]);
    if (to - from !== size || to > archive.length) {
      throw wrong();
    }
    if (same === undefined) {
      at = to;
    }
    where.push([from, to]);
    await folder(path.slice(0, path.lastIndexOf('/')));
    await fs.promises.writeFile(path, archive.slice(from, to));
    written++;
  }
  if (at !== archive.length) {
    throw wrong();
  }
  return written;
}
