/* What the form of a tool's documents on disk is written with (etalii.adp spec 116, FR-010, part D): the identity a
   document carries in its file and the files and rules of a project; the shape of a tool's documents is its own
   document.ts. A
   tool's disk/ imports these here, of the IDE's hierarchy, and never from the core, which keeps them in src/core/disk/
   and src/core/storage/. Like every module of the form, it knows neither Node nor a page. */
export * from '../../../../../core/disk/identity';
export type { DocumentIdentity } from '../../../../../core/platform/adp-file';
export * from '../../../../../core/storage/rules';
