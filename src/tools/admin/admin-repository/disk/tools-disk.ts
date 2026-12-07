/* The file of a repository of a data folder (spec 101, the folder contract, section 5): one `<name>.adp` in a
   workspace's folder that holds what identifies the repository (identity.ts), the folder of the clone in that
   workspace or the whole path of a clone outside the data folder, and when it was added. It holds no address of a
   remote: what git says of a repository is asked of git. Nothing here reads a disk. */
import { parseDocument, type Node } from 'yaml';
import { IDENTITY, identityLines, identityOf, type DocumentIdentity } from '../../../../service/disk/identity';
import { fail, once, pairsOf, quoted, text, Unreadable, word } from '../../../../service/disk/settings';
import type { DiskForm } from '../../../disk';

export interface RepositoryDocument {
  /* the name of the clone's folder, in the workspace's folder */
  folder?: string;
  /* in place of the folder: the whole path of a clone that is outside the data folder */
  outside?: string;
  /* when it was added, as a time in UTC */
  added: string;
}
/* what a file read as: what identifies the repository and what the file says of it; or why it cannot be read */
export type RepositoryRead = { identity: DocumentIdentity; repository: RepositoryDocument } | { error: string };

/* a whole path, as a POSIX system or Windows writes one */
const WHOLE = /^(\/|[A-Za-z]:[\\/]|\\\\)/;
const isName = (folder: string): boolean => !!folder && !/[\\/]/.test(folder) && folder !== '.' && folder !== '..';

export function readRepository(source: string): RepositoryRead {
  try {
    const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2' });
    if (document.errors.length) fail(`It is not YAML: ${document.errors[0].message.split('\n')[0]}`);
    const root = document.contents as Node | null;
    if (root == null) fail('It is empty.');
    const keys = once(pairsOf(root, 'The file'), 'The file', [...IDENTITY, 'folder', 'outside', 'added']);
    const identity = identityOf(keys, source);
    if (keys.has('folder') === keys.has('outside'))
      fail('A repository is in a folder of its workspace, or outside the data folder.');
    const repository: RepositoryDocument = { added: text(keys.get('added'), 'added') };
    if (keys.has('folder')) {
      const folder = text(keys.get('folder'), 'folder');
      if (!isName(folder)) fail(`folder is "${folder}": the name of a folder, never a path.`);
      repository.folder = folder;
    } else {
      const outside = text(keys.get('outside'), 'outside');
      if (!WHOLE.test(outside)) fail(`outside is "${outside}", and is the whole path of a folder.`);
      repository.outside = outside;
    }
    return { identity, repository };
  } catch (error) {
    if (error instanceof Unreadable) return { error: error.message };
    throw error;
  }
}

/* the text of a repository's file */
export function writeRepository(identity: DocumentIdentity, repository: RepositoryDocument): string {
  const lines = identityLines(identity);
  if (repository.outside !== undefined) lines.push(`outside: ${quoted(repository.outside)}`);
  else lines.push(`folder: ${word(repository.folder ?? '')}`);
  lines.push(`added: ${quoted(repository.added)}`);
  return lines.join('\n') + '\n';
}

/* a repository of a data folder (spec 101) as the form of a project on disk reads and writes it: where its clone is,
   and when it was added (src/tools/disk.ts) */
export const form: DiskForm<RepositoryDocument> = {
  read: source => {
    const read = readRepository(source);
    return 'error' in read ? read : { identity: read.identity, document: read.repository };
  },
  write: writeRepository,
  empty: () => ({ added: '' }),
};
