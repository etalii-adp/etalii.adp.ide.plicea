/* What an archive holds, read without a program of the system (etalii.adp spec 126, contracts/installable.md): a .zip
   (and a NuGet package, which is one), a .tar.gz or .tgz, and a single file that was gzipped. An archive a publisher
   made is still what somebody else wrote: an entry whose path leaves the folder, and a link of any kind, is refused
   with the whole archive, so that nothing of it is written. */
import pako from 'pako';
import type { ToolFetchedFile } from '../../../../core/platform/service/tool-service';

export type Unpack = 'zip' | 'tar.gz' | 'tgz' | 'gz' | 'nupkg';

/* the most an archive may come to unpacked, and the most files it may hold */
const MOST_BYTES = 1024 * 1024 * 1024;
const MOST_FILES = 50_000;

/* a path of an entry as a path inside the folder, or why it is none */
function inside(path: string): string {
  const plain = path.replaceAll('\\', '/').replace(/^\.\//, '');
  if (
    !plain ||
    plain.startsWith('/') ||
    /^[A-Za-z]:/.test(plain) ||
    plain.split('/').some(part => part === '..' || part === '')
  ) {
    throw new Error(`The archive holds ${JSON.stringify(path)}, which is no file inside its folder.`);
  }
  return plain;
}

const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* ---- tar -------------------------------------------------------------------------------------------------------- */

const cString = (bytes: Uint8Array): string => {
  const end = bytes.indexOf(0);
  return text(end < 0 ? bytes : bytes.subarray(0, end));
};
const octal = (bytes: Uint8Array): number => Number.parseInt(cString(bytes).trim() || '0', 8);

function untar(bytes: Uint8Array): ToolFetchedFile[] {
  const files: ToolFetchedFile[] = [];
  /* a long name, said by the entry before the one it is of (GNU's L, and POSIX's x with path=) */
  let long: string | undefined;
  for (let at = 0; at + 512 <= bytes.length;) {
    const header = bytes.subarray(at, at + 512);
    if (header.every(byte => byte === 0)) {
      break;
    }
    const size = octal(header.subarray(124, 136));
    const type = String.fromCharCode(header[156] ?? 0);
    const prefix = cString(header.subarray(345, 500));
    const name = long ?? (prefix ? `${prefix}/` : '') + cString(header.subarray(0, 100));
    const body = bytes.subarray(at + 512, at + 512 + size);
    if (body.length < size) {
      throw new Error('The archive ends in the middle of a file.');
    }
    at += 512 + Math.ceil(size / 512) * 512;
    long = undefined;
    if (type === 'L') {
      long = cString(body);
    } else if (type === 'x') {
      long = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(text(body))?.[1];
    } else if (type === 'g' || type === '5') {
      /* what holds for the whole archive, and a folder: neither is a file */
    } else if (type === '0' || type === '\0' || type === '7') {
      files.push({
        path: inside(name),
        bytes: body,
        ...(octal(header.subarray(100, 108)) & 0o111 ? { runs: true } : {}),
      });
    } else {
      throw new Error(`The archive holds ${JSON.stringify(name)}, which is a link or a device and no file.`);
    }
  }
  return files;
}

/* ---- zip -------------------------------------------------------------------------------------------------------- */

function unzip(bytes: Uint8Array): ToolFetchedFile[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  /* the end of the central directory, looked for from the end */
  let end = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 65_535); at--) {
    if (view.getUint32(at, true) === 0x06054b50) {
      end = at;
      break;
    }
  }
  if (end < 0) {
    throw new Error('The archive is no .zip file.');
  }
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) {
    throw new Error('The archive is a .zip of a size Plicea does not unpack.');
  }
  const files: ToolFetchedFile[] = [];
  for (let entry = 0; entry < count; entry++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) {
      throw new Error('The .zip file is damaged.');
    }
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const made = view.getUint16(at + 4, true) >> 8;
    const mode = view.getUint32(at + 38, true) >>> 16;
    const local = view.getUint32(at + 42, true);
    const name = text(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (flags & 1) {
      throw new Error('The .zip file is locked with a password.');
    }
    /* a symbolic link, as a system of Unix wrote it */
    if (made === 3 && (mode & 0o170000) === 0o120000) {
      throw new Error(`The archive holds ${JSON.stringify(name)}, which is a link and no file.`);
    }
    if (name.endsWith('/')) {
      continue;
    }
    if (view.getUint32(local, true) !== 0x04034b50) {
      throw new Error('The .zip file is damaged.');
    }
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + packed);
    if (data.length < packed || (method !== 0 && method !== 8)) {
      throw new Error(`The archive packs ${JSON.stringify(name)} in a way Plicea does not unpack.`);
    }
    const body = method === 0 ? data : pako.inflateRaw(data);
    if (body.length !== size) {
      throw new Error(`The archive holds ${JSON.stringify(name)} with another size than it says.`);
    }
    files.push({ path: inside(name), bytes: body, ...(made === 3 && mode & 0o111 ? { runs: true } : {}) });
  }
  return files;
}

/** The files an archive holds. `program` is the path of the program inside it: of a gzipped single file its name, and
    in every archive the file that is made one the system runs, whatever the archive says of it. `beside` names more
    files that are made so where the archive holds them: the programs the program starts itself. */
export function unpacked(
  bytes: Uint8Array,
  how: Unpack,
  program: string,
  beside: readonly string[] = [],
): ToolFetchedFile[] {
  let files: ToolFetchedFile[];
  try {
    files =
      how === 'gz'
        ? [{ path: inside(program), bytes: pako.ungzip(bytes) }]
        : how === 'zip' || how === 'nupkg'
          ? unzip(bytes)
          : untar(pako.ungzip(bytes));
  } catch (error) {
    throw new Error(error instanceof Error && error.message ? error.message : 'The archive could not be unpacked.', {
      cause: error,
    });
  }
  if (files.length > MOST_FILES || files.reduce((sum, file) => sum + file.bytes.length, 0) > MOST_BYTES) {
    throw new Error('The archive holds more than Plicea unpacks.');
  }
  const names = new Set<string>();
  for (const file of files) {
    if (names.has(file.path.toLowerCase())) {
      throw new Error(`The archive holds ${JSON.stringify(file.path)} twice.`);
    }
    names.add(file.path.toLowerCase());
  }
  if (!files.some(file => file.path === program)) {
    throw new Error(`The archive holds no ${program}.`);
  }
  return files.map(file => (file.path === program || beside.includes(file.path) ? { ...file, runs: true } : file));
}
