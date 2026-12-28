/* The facts of a repository of a data folder as the form on disk writes them (etalii.adp spec 116, FR-001, part F):
   written once, in src/core/disk/repository.ts, which the program reads too. The administration portal's repository
   tool imports them here, of the IDE's administration, and never from the core. */
export {
  readRepository,
  type RepositoryDocument,
  type RepositoryRead,
  writeRepository,
} from '../../../../../core/disk/repository';
