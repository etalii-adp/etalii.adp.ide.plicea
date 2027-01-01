/* A look at an element's own file: opened once for what the system says of it and for what it holds. One that is being
   written is looked at once it is filled (filled.ts); one that is not read for what is wrong with it is not waited
   for. */
import * as text from '../files/text';
import { type Settles, type Whole, filled } from '../filled';
import { LOOKED_AT, type Looked } from './looked';
import type { Node } from '../nodes';
import { type FileHandle, type Stats, openToRead } from '../../../files';
import { textFormOf } from '../../../loader/documents';

/* what is looked at, and how */
export interface Look {
  node: Node;
  file: string;
  /* true to read it though it is as it was when it was last looked at */
  again: boolean;
  /* true for a file that is no text, which is looked at by its start alone: that says what it is */
  binary: boolean;
  settles: Settles | undefined;
  heldAt: Whole;
}
interface Read {
  size: number;
  changedMs: number;
  read: Looked;
}
const unasked = (seen: string): Read => ({ size: 1, changedMs: 0, read: { seen } });

/* the file opened, or that it is gone or cannot be */
async function opening(file: string): Promise<{ opened: FileHandle | null; gone: boolean }> {
  try {
    return { opened: await openToRead(file), gone: false };
  } catch (error) {
    return { opened: null, gone: (error as NodeJS.ErrnoException).code === 'ENOENT' };
  }
}
/** Whether what is wrong with the file of an element is said where its level is read, as that of one that is an .adp of its
    own is, but for one that is YAML of its tool's document. */
export const saidWithLevel = ({ found }: Node): boolean => !!found.adp && !textFormOf(found.kind);

/* What is wrong with a file is looked for when it is another than it was. */
const asked = ({ node, again }: Look, seen: string): boolean => (again || seen !== node.seen) && !saidWithLevel(node);

async function holds({ file, binary, heldAt }: Look, opened: FileHandle, about: Stats, seen: string): Promise<Read> {
  const most = binary ? Math.min(about.size, LOOKED_AT) : about.size;
  const bytes = new Uint8Array(most);
  const { bytesRead } = await opened.read(bytes, 0, most, 0);
  /* a file the system said holds something, and that is empty when it is read, is being emptied */
  if (about.size && !bytesRead) {
    heldAt.set(file, about.mtimeMs);
  }
  const held = bytes.subarray(0, bytesRead);
  return {
    size: bytesRead,
    changedMs: about.mtimeMs,
    read: binary ? { seen, start: held } : { seen, read: text.read(held) },
  };
}
async function once(look: Look): Promise<Read> {
  const { node, again, binary } = look;
  const { opened, gone } = await opening(look.file);
  try {
    /* A file that was taken away after its folder was listed is no other file: that it is gone is told once, by the
       next reading of the folder. */
    if (gone && node.seen !== undefined && !again) {
      return unasked(node.seen);
    }
    const about = await opened?.stat();
    if (!opened || !about?.isFile()) {
      return unasked('');
    }
    const seen = `${about.size}/${about.mtimeMs}`;
    return asked(look, seen) && (binary || !text.tooLarge(about.size))
      ? await holds(look, opened, about, seen)
      : unasked(seen);
  } finally {
    await opened?.close();
  }
}

/** What an element's own file is by now; it throws where the file cannot be read. */
export const lookAt = (look: Look): Promise<Looked> =>
  filled(() => once(look), look.settles, undefined, { whole: look.heldAt, file: look.file });
