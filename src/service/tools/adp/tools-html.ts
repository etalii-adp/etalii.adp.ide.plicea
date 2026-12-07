/* The readers of the tools of this set whose documents are the files of a folder (src/service/tools/disk.ts,
   FolderReader), by the type of their kind, gathered apart from the rest of the forms on disk because a reader may
   read with a parser for Node (spec 099, research R4): the program and the build import them, and no page does
   (checks.mjs). */
import type { FolderReader } from '../disk';
import { reader as webPage } from './web-page/disk/tools-html';

export const READERS: Readonly<Record<string, FolderReader<unknown>>> = {
  'adp/web-page': webPage as FolderReader<unknown>,
};
