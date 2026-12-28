/* What a check of an element reads of the files beside it (etalii.adp spec 120), and which elements read which. */
import * as text from '../files/text';

/** The files beside an element, by their paths from the folder the element's file is in: as text (beside) or as their
    bytes (besideBytes), or undefined where one is not there, is no text where text is asked for, or would lie outside
    the project. */
export interface BesideReader {
  beside: (path: string) => Promise<string | undefined>;
  besideBytes: (path: string) => Promise<Uint8Array | undefined>;
}

/* a path from a folder of the project as one from its root; undefined where it leads out of it, or is the root itself */
function resolved(folder: string, relative: string): string | undefined {
  const parts = folder ? folder.split('/') : [];
  for (const part of relative.split(/[\\/]/)) {
    if (part === '..') {
      if (!parts.length) {
        return undefined;
      }
      parts.pop();
    } else if (part && part !== '.') {
      parts.push(part);
    }
  }
  return parts.length ? parts.join('/') : undefined;
}

/** Each file read is kept as one the element's findings follow: when it changes, the element is checked again. */
export class BesideFiles {
  /* the files beside the elements that the checks of elements read, each with the paths of the elements that read it */
  private readonly readers = new Map<string, Set<string>>();
  private readonly bytesAt: (path: string) => Promise<Uint8Array>;

  constructor(bytesAt: (path: string) => Promise<Uint8Array>) {
    this.bytesAt = bytesAt;
  }

  /* the elements whose check read a file, by the paths of their own files */
  readersOf(path: string): string[] {
    return [...(this.readers.get(path) ?? [])];
  }
  /* what the check of the element at a path reads with, which read nothing yet */
  readerOf(itemPath: string): BesideReader {
    for (const readers of this.readers.values()) {
      readers.delete(itemPath);
    }
    return {
      beside: async relative => {
        const bytes = await this.read(itemPath, relative);
        if (!bytes || text.tooLarge(bytes.length)) {
          return undefined;
        }
        const read = text.read(bytes);
        return 'notText' in read ? undefined : read.text;
      },
      besideBytes: relative => this.read(itemPath, relative),
    };
  }
  private async read(itemPath: string, relative: string): Promise<Uint8Array | undefined> {
    const path = resolved(itemPath.split('/').slice(0, -1).join('/'), relative);
    if (path === undefined) {
      return undefined;
    }
    const readers = this.readers.get(path) ?? new Set();
    this.readers.set(path, readers.add(itemPath));
    try {
      return await this.bytesAt(path);
    } catch {
      return undefined;
    }
  }
}
