/* The file of a repository of a data folder (spec 101, the folder contract, section 5): one `<name>.adp` in a
   workspace's folder that holds what identifies the repository (identity.ts), the folder of the clone in that
   workspace or the whole path of a clone outside the data folder, and when it was added. It holds no address of a
   remote: what git says of a repository is asked of git. Nothing here reads a disk. The program reads and writes it
   (service/workspace/admin/data-folder.ts), and the system tool admin-repository hands it on as its form, so it is
   part of the form of a project on disk rather than of the tool (modularity analysis F4). */
import { parseDocument, type Node } from 'yaml';
import { IDENTITY, identityLines, identityOf } from './identity';
import type { DocumentIdentity } from '../platform/adp-file';
import { fail, pairsOf, Unreadable } from './pairs-of';
import { once, text } from './settings';
import { quoted, word } from './write-settings';
import { nth } from '../platform/present';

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

/* Reads the description of a repository from its YAML, or says what is wrong with it. */
export function readRepository(source: string): RepositoryRead {
  try {
    const document = parseDocument(source, { uniqueKeys: false, schema: 'core', version: '1.2' });
    if (document.errors.length) {
      fail(`It is not YAML: ${nth(document.errors, 0).message.split('\n')[0]}`);
    }
    const root = document.contents as Node | null;
    if (root == null) {
      fail('It is empty.');
    }
    const keys = once(pairsOf(root, 'The file'), 'The file', [...IDENTITY, 'folder', 'outside', 'added']);
    const identity = identityOf(keys, source);
    if (keys.has('folder') === keys.has('outside')) {
      fail('A repository is in a folder of its workspace, or outside the data folder.');
    }
    const repository: RepositoryDocument = { added: text(keys.get('added'), 'added') };
    if (keys.has('folder')) {
      const folder = text(keys.get('folder'), 'folder');
      if (!isName(folder)) {
        fail(`folder is "${folder}": the name of a folder, never a path.`);
      }
      repository.folder = folder;
    } else {
      const outside = text(keys.get('outside'), 'outside');
      if (!WHOLE.test(outside)) {
        fail(`outside is "${outside}", and is the whole path of a folder.`);
      }
      repository.outside = outside;
    }
    return { identity, repository };
  } catch (error) {
    if (error instanceof Unreadable) {
      return { error: error.message };
    }
    throw error;
  }
}

/* the text of a repository's file */
export function writeRepository(identity: DocumentIdentity, repository: RepositoryDocument): string {
  const lines = identityLines(identity);
  if (repository.outside !== undefined) {
    lines.push(`outside: ${quoted(repository.outside)}`);
  } else {
    lines.push(`folder: ${word(repository.folder ?? '')}`);
  }
  lines.push(`added: ${quoted(repository.added)}`);
  return lines.join('\n') + '\n';
}
