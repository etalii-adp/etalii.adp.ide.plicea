/* The form on disk of a repository of a data folder: written once, in src/core/disk/repository.ts, which the program
   reads and writes the file with too (admin-repository is a system tool). */
import {
  readRepository,
  writeRepository,
  type RepositoryDocument,
} from '../../../../ide/ide-administration/0.0.1/disk/public';
import type { DiskForm } from '../../../../../core/platform/disk';

/* a repository of a data folder (spec 101) as the form of a project on disk reads and writes it: where its clone is,
   and when it was added (src/core/platform/disk.ts) */
export const form: DiskForm<RepositoryDocument> = {
  read: source => {
    const read = readRepository(source);
    return 'error' in read ? read : { identity: read.identity, document: read.repository };
  },
  write: writeRepository,
  empty: () => ({ added: '' }),
};
