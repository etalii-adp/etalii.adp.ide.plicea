/* What a tool's backend describes its documents with (etalii.adp spec 116, FR-010, part D): what the form on disk is
   written with (disk/public.ts), the views of an item and the merge of a text. A tool's service/ imports these here,
   of the IDE's hierarchy, and never from the core, which keeps them in src/core/disk/ and src/core/storage/. */
export * from '../disk/public';
export * from '../../../../../core/storage/views';
export * from '../../../../../core/storage/merge-text';
/* and, for the tool that serves git (git-storage), the backend's items, texts, changes, ids and root files */
export * from '../../../../../core/storage/backend';
export * from '../../../../../core/storage/text';
export * from '../../../../../core/storage/changes';
export * from '../../../../../core/storage/ids';
export * from '../../../../../core/disk/root-files';
