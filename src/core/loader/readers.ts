/* The readers of the elements whose documents are the files of their folders (src/core/platform/disk.ts,
   FolderReader), from every tool set, by the type of the kind their .adp names. A reader may read with a parser that
   is for Node, so the program, the worker of a clone and the build import this, and no page does (checks.mjs). */
import { readersGiven } from './set';
import type { FolderReader } from '../platform/disk';
import { toolOf } from '../platform/kind';

const READERS = (): Readonly<Record<string, FolderReader<unknown>>> => readersGiven();

/* the reader of a kind, by its type with or without a version; none for a kind kept any other way */
export function folderReaderOf(type: string): FolderReader<unknown> | undefined {
  const bare = toolOf(type);
  return Object.hasOwn(READERS(), bare) ? READERS()[bare] : undefined;
}
