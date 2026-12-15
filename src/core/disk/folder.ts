/* An element whose document is the files of its folder (project-format.md, section 12): the folder form its tool
   provides (src/tools/disk.ts), found by the type of the kind its .adp names, from the tool sets as
   src/tools/packaged.ts makes them. What writes such an element asks the form for the files and their texts; nothing here names a file of any
   tool. Nothing here reads a disk. */
import { allTools, merged, once } from '../../tools/set';
import type { FolderForm } from '../../tools/disk';
import { toolOf } from '../../tools/kind';

const FOLDERS = once((): Readonly<Record<string, FolderForm<unknown>>> => merged(...allTools()).folders);

/* the folder form of a kind, by its type with or without a version; none for a kind kept any other way */
export function folderFormOf(type: string): FolderForm<unknown> | undefined {
  const bare = toolOf(type);
  return Object.hasOwn(FOLDERS(), bare) ? FOLDERS()[bare] : undefined;
}
