/* What a check of an element reads of the files beside it (etalii.adp spec 120), each noted as one its
   findings follow (src/core/platform/service/follows.ts): when it changes, the element is checked again. */
import type { BesideReader } from '../checks/check-job';
import type { Follows } from '../../../platform/service/follows';
import * as text from '../files/text';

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

/** What the check of the element at a path reads with, which read nothing yet. */
export function besideOf(
  itemPath: string,
  follows: Follows,
  bytesAt: (path: string) => Promise<Uint8Array>,
): BesideReader {
  const following = follows.begin(itemPath);
  const folder = itemPath.split('/').slice(0, -1).join('/');
  const read = async (relative: string): Promise<Uint8Array | undefined> => {
    const path = resolved(folder, relative);
    if (path === undefined) {
      return undefined;
    }
    following.reads(path);
    try {
      return await bytesAt(path);
    } catch {
      return undefined;
    }
  };
  return {
    beside: async relative => {
      const bytes = await read(relative);
      if (!bytes || text.tooLarge(bytes.length)) {
        return undefined;
      }
      const made = text.read(bytes);
      return 'notText' in made ? undefined : made.text;
    },
    besideBytes: read,
  };
}
